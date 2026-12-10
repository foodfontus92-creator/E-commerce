package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@RestController
public class AdminMediaController {

    private static final long MAX_IMAGE_BYTES = 5L * 1024L * 1024L;
    private static final int MAX_DIMENSION_PX = 4096;
    private final Path productsUploadRoot;

    public AdminMediaController(
        @Value("${app.uploads.products-dir:./uploads/products}") String productsDir
    ) {
        this.productsUploadRoot = Paths.get(productsDir).toAbsolutePath().normalize();
    }

    @PostMapping(value = "/api/v1/admin/uploads/products", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> uploadProductImage(
        @RequestParam("file") MultipartFile file
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BusinessValidationException("Debes seleccionar un archivo de imagen.");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new BusinessValidationException("La imagen no puede superar los 5 MB.");
        }

        byte[] rawBytes = file.getBytes();
        String ext = detectImageExtension(rawBytes);
        if (ext == null) {
            throw new BusinessValidationException("Formato inválido. Solo se permiten imágenes JPG, PNG o WEBP.");
        }

        byte[] sanitizedBytes = sanitizeImageBytes(rawBytes, ext);

        Long tenantId = TenantContext.getTenantId() != null ? TenantContext.getTenantId() : 1L;
        Path tenantDir = productsUploadRoot.resolve("tenant-" + tenantId).normalize();
        if (!tenantDir.startsWith(productsUploadRoot)) {
            throw new BusinessValidationException("Directorio de destino inválido.");
        }
        Files.createDirectories(tenantDir);

        String filename = UUID.randomUUID() + "." + ext;
        Path target = tenantDir.resolve(filename).normalize();
        if (!target.startsWith(tenantDir)) {
            throw new BusinessValidationException("Ruta de archivo no permitida.");
        }

        try (InputStream in = new ByteArrayInputStream(sanitizedBytes)) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        }

        String publicUrl = ServletUriComponentsBuilder.fromCurrentContextPath()
            .path("/api/v1/media/products/tenant-")
            .path(String.valueOf(tenantId))
            .path("/")
            .path(filename)
            .toUriString();

        return ResponseEntity.ok(Map.of("url", publicUrl));
    }

    @GetMapping("/api/v1/media/products/{tenantFolder}/{filename:.+}")
    public ResponseEntity<Resource> serveProductImage(
        @PathVariable String tenantFolder,
        @PathVariable String filename
    ) throws IOException {
        if (!tenantFolder.matches("^tenant-\\d+$") || !filename.matches("^[a-z0-9\\-]+\\.(jpg|png|webp)$")) {
            return ResponseEntity.badRequest().build();
        }

        Path filePath = productsUploadRoot.resolve(tenantFolder).resolve(filename).normalize();
        if (!filePath.startsWith(productsUploadRoot) || !Files.isRegularFile(filePath)) {
            return ResponseEntity.notFound().build();
        }

        Resource resource = new UrlResource(filePath.toUri());
        MediaType mediaType = filename.endsWith(".png")
            ? MediaType.IMAGE_PNG
            : filename.endsWith(".webp")
                ? MediaType.parseMediaType("image/webp")
                : MediaType.IMAGE_JPEG;

        return ResponseEntity.ok()
            .contentType(mediaType)
            .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic())
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
            .header("X-Content-Type-Options", "nosniff")
            .header("Content-Security-Policy", "default-src 'none'; sandbox")
            .body(resource);
    }

    private byte[] sanitizeImageBytes(byte[] rawBytes, String ext) throws IOException {
        if ("webp".equals(ext)) {
            return rawBytes;
        }
        BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(rawBytes));
        if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) {
            throw new BusinessValidationException("El archivo de imagen está corrupto o no es válido.");
        }
        if (decoded.getWidth() > MAX_DIMENSION_PX || decoded.getHeight() > MAX_DIMENSION_PX) {
            throw new BusinessValidationException("La resolución máxima permitida es 4096x4096 píxeles.");
        }
        ByteArrayOutputStream cleanOut = new ByteArrayOutputStream();
        boolean written = ImageIO.write(decoded, ext, cleanOut);
        if (!written) {
            throw new BusinessValidationException("No se pudo procesar la imagen seleccionada.");
        }
        return cleanOut.toByteArray();
    }

    private String detectImageExtension(byte[] header) {
        if (header == null || header.length < 12) return null;

        if ((header[0] & 0xFF) == 0xFF && (header[1] & 0xFF) == 0xD8 && (header[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        if ((header[0] & 0xFF) == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47) {
            return "png";
        }
        if (header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
            && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P') {
            return "webp";
        }
        return null;
    }
}