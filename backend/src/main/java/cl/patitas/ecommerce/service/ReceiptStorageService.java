package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.exception.BusinessValidationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

@Service
public class ReceiptStorageService {

    public static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024; // 5 MB

    public record StoredReceipt(String storedFileName, String contentType) {}
    public record LoadedReceipt(Resource resource, String contentType, String fileName) {}

    private final Path rootDir;

    public ReceiptStorageService(
        @Value("${app.uploads.receipts-dir:./uploads/receipts}") String receiptsDir
    ) {
        this.rootDir = Paths.get(receiptsDir).toAbsolutePath().normalize();
    }

    public StoredReceipt storeReceipt(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessValidationException("Debes adjuntar un archivo de comprobante.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new BusinessValidationException("El comprobante supera el tamaño máximo permitido de 5 MB.");
        }

        byte[] header = new byte[12];
        int bytesRead;
        try (InputStream is = file.getInputStream()) {
            bytesRead = is.readNBytes(header, 0, header.length);
        } catch (IOException ex) {
            throw new BusinessValidationException("No se pudo leer el archivo adjunto.");
        }

        DetectedFileType detected = detectMagicType(header, bytesRead);
        String safeFileName = UUID.randomUUID() + detected.extension();

        try {
            Files.createDirectories(rootDir);
            Path targetPath = rootDir.resolve(safeFileName).normalize();
            if (!targetPath.startsWith(rootDir)) {
                throw new BusinessValidationException("Ruta de almacenamiento inválida.");
            }
            try (InputStream copyStream = file.getInputStream()) {
                Files.copy(copyStream, targetPath, StandardCopyOption.REPLACE_EXISTING);
            }
            return new StoredReceipt(safeFileName, detected.mimeType());
        } catch (IOException ex) {
            throw new IllegalStateException("Error almacenando comprobante de transferencia.", ex);
        }
    }

    public LoadedReceipt loadReceipt(String storedFileName) {
        if (storedFileName == null || storedFileName.isBlank() || storedFileName.contains("..") || storedFileName.contains("/") || storedFileName.contains("\\")) {
            throw new BusinessValidationException("Nombre de archivo de comprobante inválido.");
        }
        Path targetPath = rootDir.resolve(storedFileName).normalize();
        if (!targetPath.startsWith(rootDir) || !Files.exists(targetPath)) {
            throw new BusinessValidationException("El archivo de comprobante no está disponible.");
        }

        String contentType = switch (getExtension(storedFileName)) {
            case ".jpg" -> "image/jpeg";
            case ".png" -> "image/png";
            case ".pdf" -> "application/pdf";
            default -> "application/octet-stream";
        };

        try {
            Resource resource = new UrlResource(targetPath.toUri());
            return new LoadedReceipt(resource, contentType, storedFileName);
        } catch (MalformedURLException ex) {
            throw new BusinessValidationException("No se pudo abrir el comprobante.");
        }
    }

    private DetectedFileType detectMagicType(byte[] header, int len) {
        // JPEG: FF D8 FF
        if (len >= 3
            && (header[0] & 0xFF) == 0xFF
            && (header[1] & 0xFF) == 0xD8
            && (header[2] & 0xFF) == 0xFF) {
            return new DetectedFileType("image/jpeg", ".jpg");
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (len >= 8
            && (header[0] & 0xFF) == 0x89
            && header[1] == 0x50
            && header[2] == 0x4E
            && header[3] == 0x47
            && header[4] == 0x0D
            && header[5] == 0x0A
            && header[6] == 0x1A
            && header[7] == 0x0A) {
            return new DetectedFileType("image/png", ".png");
        }
        // PDF: %PDF- (25 50 44 46 2D)
        if (len >= 5
            && header[0] == 0x25
            && header[1] == 0x50
            && header[2] == 0x44
            && header[3] == 0x46
            && header[4] == 0x2D) {
            return new DetectedFileType("application/pdf", ".pdf");
        }

        throw new BusinessValidationException(
            "Formato de archivo no permitido. Solo se aceptan imágenes JPEG, PNG o documentos PDF válidos."
        );
    }

    private String getExtension(String fileName) {
        int idx = fileName.lastIndexOf('.');
        return idx >= 0 ? fileName.substring(idx).toLowerCase() : "";
    }

    private record DetectedFileType(String mimeType, String extension) {}
}
