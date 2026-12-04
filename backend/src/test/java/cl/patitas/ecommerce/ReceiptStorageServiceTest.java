package cl.patitas.ecommerce;

import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.service.ReceiptStorageService;
import cl.patitas.ecommerce.service.ReceiptStorageService.StoredReceipt;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ReceiptStorageServiceTest {

    @TempDir
    Path tempDir;

    @Test
    void acceptsValidPngMagicBytesAndRenamesWithUuid() {
        ReceiptStorageService service = new ReceiptStorageService(tempDir.toString());
        byte[] pngHeader = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D};
        MockMultipartFile file = new MockMultipartFile("file", "../../evil.png", "image/png", pngHeader);

        StoredReceipt stored = service.storeReceipt(file);

        assertThat(stored.contentType()).isEqualTo("image/png");
        assertThat(stored.storedFileName()).endsWith(".png").doesNotContain("evil");
        assertThat(Files.exists(tempDir.resolve(stored.storedFileName()))).isTrue();
    }

    @Test
    void rejectsScriptPayloadDisguisedAsJpeg() {
        ReceiptStorageService service = new ReceiptStorageService(tempDir.toString());
        byte[] fakeJpg = "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile file = new MockMultipartFile("file", "comprobante.jpg", "image/jpeg", fakeJpg);

        assertThatThrownBy(() -> service.storeReceipt(file))
            .isInstanceOf(BusinessValidationException.class)
            .hasMessageContaining("JPEG, PNG o documentos PDF");
    }

    @Test
    void rejectsFilesExceedingFiveMegabytes() {
        ReceiptStorageService service = new ReceiptStorageService(tempDir.toString());
        byte[] oversized = new byte[5 * 1024 * 1024 + 10];
        oversized[0] = (byte) 0xFF;
        oversized[1] = (byte) 0xD8;
        oversized[2] = (byte) 0xFF;
        MockMultipartFile file = new MockMultipartFile("file", "big.jpg", "image/jpeg", oversized);

        assertThatThrownBy(() -> service.storeReceipt(file))
            .isInstanceOf(BusinessValidationException.class)
            .hasMessageContaining("5 MB");
    }
}
