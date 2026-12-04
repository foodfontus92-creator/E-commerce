package cl.patitas.ecommerce.dto;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;

public final class DeliveryDtos {
    private DeliveryDtos() {}

    public record DeliverySlotDto(
        LocalDate date,
        String dayNameEs,
        String labelEs,
        String timeWindow,
        int remainingSlots,
        int maxSlots,
        boolean sameDay
    ) {}

    public record DeliverySlotsResponse(
        ZonedDateTime currentSantiagoTime,
        String cutoffTime,
        boolean sameDayCutoffPassed,
        String ruleSummary,
        List<DeliverySlotDto> slots
    ) {}
}
