package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Coupon;
import cl.patitas.ecommerce.domain.enums.CouponDiscountType;
import cl.patitas.ecommerce.dto.AdminDtos.ValidateCouponRequest;
import cl.patitas.ecommerce.dto.AdminDtos.ValidateCouponResponse;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.repository.CouponRepository;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Locale;

@Service
public class CouponService {

    private final CouponRepository couponRepository;
    private final Clock clock;

    public CouponService(CouponRepository couponRepository, Clock clock) {
        this.couponRepository = couponRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ValidateCouponResponse validatePreview(ValidateCouponRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        String normalizedCode = normalizeCode(request.code());
        Coupon coupon = couponRepository.findByTenantIdAndCodeIgnoreCase(tenantId, normalizedCode)
            .orElseThrow(() -> new BusinessValidationException("El código promocional no existe en esta tienda."));

        int discountClp = validateAndComputeDiscount(coupon, request.subtotalClp());
        return new ValidateCouponResponse(
            true,
            coupon.getCode(),
            coupon.getDiscountType(),
            coupon.getDiscountValue(),
            discountClp,
            coupon.getMinOrderClp(),
            "Cupón aplicado correctamente."
        );
    }

    public int validateAndComputeDiscount(Coupon coupon, int subtotalClp) {
        if (!coupon.isActive()) {
            throw new BusinessValidationException("Este cupón se encuentra inactivo.");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (coupon.getValidFrom() != null && now.isBefore(coupon.getValidFrom())) {
            throw new BusinessValidationException("Este cupón aún no inicia su vigencia.");
        }
        if (coupon.getValidUntil() != null && now.isAfter(coupon.getValidUntil())) {
            throw new BusinessValidationException("Este cupón ha expirado.");
        }
        if (coupon.getMaxUses() != null && coupon.getCurrentUses() >= coupon.getMaxUses()) {
            throw new BusinessValidationException("Este cupón alcanzó el máximo de usos permitidos.");
        }
        int minOrder = coupon.getMinOrderClp() != null ? coupon.getMinOrderClp() : 0;
        if (subtotalClp < minOrder) {
            throw new BusinessValidationException(
                "El monto mínimo de compra para este cupón es $" + minOrder + " CLP."
            );
        }

        int discount;
        if (coupon.getDiscountType() == CouponDiscountType.PERCENTAGE) {
            int pct = Math.min(100, Math.max(0, coupon.getDiscountValue()));
            discount = (int) Math.round(subtotalClp * (pct / 100.0));
        } else {
            discount = Math.max(0, coupon.getDiscountValue());
        }
        return Math.min(subtotalClp, discount);
    }

    public String normalizeCode(String rawCode) {
        if (rawCode == null) {
            return "";
        }
        return rawCode.trim().toUpperCase(Locale.ROOT);
    }
}
