package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.AdminDtos.CategoryResponse;
import cl.patitas.ecommerce.dto.ProductDtos.CatalogTagDto;
import cl.patitas.ecommerce.repository.CatalogTagRepository;
import cl.patitas.ecommerce.repository.CategoryRepository;
import cl.patitas.ecommerce.security.TenantContext;
import cl.patitas.ecommerce.service.DtoMapper;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {

    private final CategoryRepository categoryRepository;
    private final CatalogTagRepository catalogTagRepository;
    private final DtoMapper dtoMapper;

    public CategoryController(
            CategoryRepository categoryRepository,
            CatalogTagRepository catalogTagRepository,
            DtoMapper dtoMapper
    ) {
        this.categoryRepository = categoryRepository;
        this.catalogTagRepository = catalogTagRepository;
        this.dtoMapper = dtoMapper;
    }

    @GetMapping
    public ResponseEntity<List<CategoryResponse>> listActive() {
        Long tenantId = TenantContext.requireTenantId();
        List<CategoryResponse> items = categoryRepository.findAllByTenantIdAndActiveTrueOrderByNameAsc(tenantId)
                .stream()
                .map(dtoMapper::toCategoryResponse)
                .toList();
        return ResponseEntity.ok(items);
    }

    @GetMapping("/tags")
    public ResponseEntity<List<CatalogTagDto>> listActiveTags() {
        Long tenantId = TenantContext.requireTenantId();
        List<CatalogTagDto> items = catalogTagRepository.findAllByTenantIdAndActiveTrueOrderByGroupNameAscNameAsc(tenantId)
                .stream()
                .map(dtoMapper::toCatalogTagDto)
                .toList();
        return ResponseEntity.ok(items);
    }
}