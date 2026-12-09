package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.PetType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public final class ProductDtos {
    private ProductDtos() {}

    public record CatalogTagDto(
            UUID id,
            String groupName,
            String name,
            String slug,
            boolean active
    ) {}

    public record ProductVariantResponse(
            UUID id,
            BigDecimal weightKg,
            String sku,
            Integer priceClp,
            Integer subscriptionDiscountPercent,
            Integer subscriptionPriceClp,
            Integer stock
    ) {}

    public record ProductResponse(
            UUID id,
            String name,
            String slug,
            String description,
            PetType petType,
            LifeStage lifeStage,
            FoodType foodType,
            String brand,
            String imageUrl,
            boolean active,
            boolean featured,
            UUID categoryId,
            String categoryName,
            List<ProductVariantResponse> variants,
            List<CatalogTagDto> tags
    ) {}

    public record VariantUpsertRequest(
            @NotNull(message = "El peso en kg es obligatorio.")
            @DecimalMin(value = "0.05", message = "El peso debe ser mayor a 0.05 kg.")
            BigDecimal weightKg,

            @NotBlank(message = "El SKU es obligatorio.")
            @Size(max = 80)
            String sku,

            @NotNull(message = "El precio en CLP es obligatorio.")
            @Min(value = 100, message = "El precio mínimo es $100 CLP.")
            Integer priceClp,

            @NotNull
            @Min(0)
            @Max(50)
            Integer subscriptionDiscountPercent,

            @NotNull
            @Min(0)
            Integer stock
    ) {}

    public record ProductUpsertRequest(
            @NotBlank(message = "El nombre del producto es obligatorio.")
            @Size(max = 180)
            String name,

            @NotBlank(message = "El slug es obligatorio.")
            @Size(max = 200)
            String slug,

            @NotBlank(message = "La descripción es obligatoria.")
            String description,

            PetType petType,

            LifeStage lifeStage,

            FoodType foodType,

            @NotBlank(message = "La marca es obligatoria.")
            @Size(max = 100)
            String brand,

            @NotBlank(message = "La URL de imagen es obligatoria.")
            @Size(max = 500)
            String imageUrl,

            boolean active,

            UUID categoryId,

            List<UUID> tagIds,

            @Valid
            List<VariantUpsertRequest> variants
    ) {}
}