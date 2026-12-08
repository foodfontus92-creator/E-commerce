package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.PetType;
import cl.patitas.ecommerce.dto.ProductDtos.ProductResponse;
import cl.patitas.ecommerce.service.ProductService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    public ResponseEntity<List<ProductResponse>> list(
        @RequestParam(required = false) PetType petType,
        @RequestParam(required = false) LifeStage lifeStage,
        @RequestParam(required = false) FoodType foodType,
        @RequestParam(required = false) String brand,
        @RequestParam(required = false) String search,
        @RequestParam(required = false) UUID categoryId
    ) {
        return ResponseEntity.ok(
            productService.listActiveProducts(petType, lifeStage, foodType, brand, search, categoryId)
        );
    }

    @GetMapping("/{slug}")
    public ResponseEntity<ProductResponse> getBySlug(@PathVariable String slug) {
        return ResponseEntity.ok(productService.getBySlug(slug));
    }
}
