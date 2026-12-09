package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.entity.OrderItem;
import cl.patitas.ecommerce.domain.entity.ProductVariant;
import cl.patitas.ecommerce.exception.InsufficientStockException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.ProductVariantRepository;
import org.springframework.stereotype.Service;

@Service
public class InventoryService {

    private final ProductVariantRepository variantRepository;

    public InventoryService(ProductVariantRepository variantRepository) {
        this.variantRepository = variantRepository;
    }

    public void reserveOrderStock(Order order) {
        for (OrderItem item : order.getItems()) {
            ProductVariant variant = variantRepository.findByIdForUpdate(item.getVariant().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada: " + item.getVariant().getId()));

            if (variant.getStock() < item.getQuantity()) {
                throw new InsufficientStockException(
                    "Stock insuficiente para " + variant.getProduct().getName()
                        + " (" + variant.getWeightKg() + " kg). Disponible: " + variant.getStock()
                );
            }
            variant.setStock(variant.getStock() - item.getQuantity());
            variantRepository.save(variant);
        }
    }

    public void restockOrderItems(Order order) {
        for (OrderItem item : order.getItems()) {
            ProductVariant variant = variantRepository.findByIdForUpdate(item.getVariant().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada: " + item.getVariant().getId()));
            variant.setStock(variant.getStock() + item.getQuantity());
            variantRepository.save(variant);
        }
    }
}
