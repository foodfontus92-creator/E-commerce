package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.*;
import cl.patitas.ecommerce.dto.AdminDtos.CategoryResponse;
import cl.patitas.ecommerce.dto.AdminDtos.CouponResponse;
import cl.patitas.ecommerce.dto.AdminDtos.StoreUserResponse;
import cl.patitas.ecommerce.dto.AuthDtos.UserProfileResponse;
import cl.patitas.ecommerce.dto.OrderDtos.*;
import cl.patitas.ecommerce.dto.ProductDtos.*;
import cl.patitas.ecommerce.dto.SubscriptionDtos.SubscriptionResponse;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;

@Component
public class DtoMapper {

    public UserProfileResponse toUserProfile(User user) {
        return new UserProfileResponse(
            user.getId(),
            user.getFullName(),
            user.getEmail(),
            user.getPhoneWhatsapp(),
            user.getRole(),
            user.getAddress(),
            user.getCommune()
        );
    }

    public CatalogTagDto toCatalogTagDto(CatalogTag tag) {
        return new CatalogTagDto(
                tag.getId(),
                tag.getGroupName(),
                tag.getName(),
                tag.getSlug(),
                tag.isActive()
        );
    }

    public ProductResponse toProductResponse(Product product) {
        List<ProductVariantResponse> variants = product.getVariants().stream()
                .collect(java.util.stream.Collectors.toMap(
                        ProductVariant::getId,
                        java.util.function.Function.identity(),
                        (a, b) -> a
                ))
                .values().stream()
                .sorted(Comparator.comparing(ProductVariant::getWeightKg))
                .map(this::toVariantResponse)
                .toList();

        List<CatalogTagDto> tags = product.getTags() == null
                ? List.of()
                : product.getTags().stream()
                .sorted(Comparator.comparing(CatalogTag::getGroupName).thenComparing(CatalogTag::getName))
                .map(this::toCatalogTagDto)
                .toList();

        Category category = product.getCategory();
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getSlug(),
                product.getDescription(),
                product.getPetType(),
                product.getLifeStage(),
                product.getFoodType(),
                product.getBrand(),
                product.getImageUrl(),
                product.isActive(),
                product.isFeatured(),
                category != null ? category.getId() : null,
                category != null ? category.getName() : null,
                variants,
                tags
        );
    }

    public ProductVariantResponse toVariantResponse(ProductVariant variant) {
        return new ProductVariantResponse(
            variant.getId(),
            variant.getWeightKg(),
            variant.getSku(),
            variant.getPriceClp(),
            variant.getSubscriptionDiscountPercent(),
            variant.calculateSubscriptionPriceClp(),
            variant.getStock()
        );
    }

    public OrderResponse toOrderResponse(Order order) {
        List<OrderItemResponse> itemDtos = order.getItems().stream()
            .map(item -> new OrderItemResponse(
                item.getId(),
                item.getVariant().getId(),
                item.getVariant().getProduct().getName(),
                item.getVariant().getProduct().getBrand(),
                item.getVariant().getWeightKg(),
                item.getVariant().getSku(),
                item.getQuantity(),
                item.getUnitPriceClp(),
                item.getUnitPriceClp() * item.getQuantity(),
                item.isSubscription()
            ))
            .toList();

        PaymentSummaryResponse paymentDto = order.getPaymentTransactions().stream()
            .findFirst()
            .map(tx -> new PaymentSummaryResponse(
                tx.getId(),
                tx.getPaymentMethod(),
                tx.getStatus(),
                tx.getAmountClp(),
                tx.getWebpayToken(),
                tx.getAuthorizationCode(),
                tx.getPaymentTypeCode(),
                tx.getInstallmentsNumber(),
                tx.getCardNumber(),
                tx.getTransferReceiptUrl(),
                tx.getWalletProvider(),
                tx.getTransactionDate()
            ))
            .orElse(null);

        return new OrderResponse(
            order.getId(),
            order.getOrderNumber(),
            order.getCustomerName(),
            order.getCustomerEmail(),
            order.getCustomerWhatsapp(),
            order.getShippingAddress(),
            order.getCommune(),
            order.getDeliveryType(),
            order.getScheduledDeliveryDate(),
            order.getDeliveryTimeWindow(),
            order.getSubtotalClp(),
            order.getShippingCostClp(),
            order.getCouponCode(),
            order.getDiscountClp() != null ? order.getDiscountClp() : 0,
            order.getTotalClp(),
            order.getOrderStatus(),
            order.getDeliveryStatus(),
            order.getDriverName(),
            order.getDriverPhone(),
            order.getDeliveryNotes(),
            order.getDeliveryToken(),
            order.getTrackingToken(),
            order.getDeliveredAt(),
            order.getDeliveryConfirmedBy(),
            order.getReturnReason(),
            order.getReturnedAt(),
            order.isRestockedOnReturn(),
            order.getCreatedAt(),
            itemDtos,
            paymentDto
        );
    }

    public PublicOrderTrackingResponse toPublicTracking(Order order, boolean includeSensitiveDriverDetails) {
        List<OrderItemResponse> itemDtos = order.getItems().stream()
            .map(item -> new OrderItemResponse(
                item.getId(),
                item.getVariant().getId(),
                item.getVariant().getProduct().getName(),
                item.getVariant().getProduct().getBrand(),
                item.getVariant().getWeightKg(),
                item.getVariant().getSku(),
                item.getQuantity(),
                item.getUnitPriceClp(),
                item.getUnitPriceClp() * item.getQuantity(),
                item.isSubscription()
            ))
            .toList();

        String publicDriverName = includeSensitiveDriverDetails
            ? order.getDriverName()
            : extractDriverFirstName(order.getDriverName());
        String publicDriverPhone = includeSensitiveDriverDetails ? order.getDriverPhone() : null;

        return new PublicOrderTrackingResponse(
            order.getOrderNumber(),
            order.getOrderStatus(),
            order.getDeliveryStatus(),
            order.getDeliveryType(),
            order.getScheduledDeliveryDate(),
            order.getDeliveryTimeWindow(),
            order.getCommune(),
            publicDriverName,
            publicDriverPhone,
            order.getDeliveryNotes(),
            order.getTotalClp(),
            order.getCreatedAt(),
            itemDtos
        );
    }

    private String extractDriverFirstName(String fullName) {
        if (fullName == null) {
            return null;
        }
        String trimmed = fullName.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        int spaceIdx = trimmed.indexOf(' ');
        return spaceIdx > 0 ? trimmed.substring(0, spaceIdx) : trimmed;
    }

    public SubscriptionResponse toSubscriptionResponse(Subscription sub) {
        ProductVariant variant = sub.getVariant();
        Product product = variant.getProduct();
        return new SubscriptionResponse(
            sub.getId(),
            variant.getId(),
            product.getName(),
            product.getBrand(),
            product.getImageUrl(),
            variant.getWeightKg(),
            variant.getPriceClp(),
            variant.calculateSubscriptionPriceClp(),
            variant.getSubscriptionDiscountPercent(),
            sub.getFrequencyDays(),
            sub.getPreferredDeliveryDay(),
            sub.getNextBillingDate(),
            sub.isActive()
        );
    }

    public CategoryResponse toCategoryResponse(Category category) {
        return new CategoryResponse(
            category.getId(),
            category.getName(),
            category.getSlug(),
            category.getDescription(),
            category.getImageUrl(),
            category.isActive()
        );
    }

    public CouponResponse toCouponResponse(Coupon coupon) {
        return new CouponResponse(
            coupon.getId(),
            coupon.getCode(),
            coupon.getDescription(),
            coupon.getDiscountType(),
            coupon.getDiscountValue(),
            coupon.getMinOrderClp(),
            coupon.getMaxUses(),
            coupon.getCurrentUses(),
            coupon.getValidFrom(),
            coupon.getValidUntil(),
            coupon.isActive()
        );
    }

    public StoreUserResponse toStoreUserResponse(User user) {
        return new StoreUserResponse(
            user.getId(),
            user.getFullName(),
            user.getEmail(),
            user.getPhoneWhatsapp(),
            user.getRole(),
            user.isEnabled(),
            user.getCreatedAt()
        );
    }
}
