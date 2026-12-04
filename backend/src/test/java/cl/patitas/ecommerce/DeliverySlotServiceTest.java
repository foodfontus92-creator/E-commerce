package cl.patitas.ecommerce;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.dto.DeliveryDtos.DeliverySlotsResponse;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.service.DeliverySlotService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeliverySlotServiceTest {

    @Mock
    private OrderRepository orderRepository;

    private final DeliveryProperties properties = new DeliveryProperties(30, 45000, 3990, "10:00 - 18:00");

    private DeliverySlotService buildServiceAt(int year, int month, int day, int hour, int minute) {
        LocalDateTime localDateTime = LocalDateTime.of(year, month, day, hour, minute);
        Clock fixedClock = Clock.fixed(
            localDateTime.atZone(ClockConfig.SANTIAGO_ZONE).toInstant(),
            ClockConfig.SANTIAGO_ZONE
        );
        return new DeliverySlotService(fixedClock, orderRepository, properties);
    }

    @Test
    void mondayBefore1400EnablesSameDayDelivery() {
        when(orderRepository.countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
            eq(DeliveryType.DELIVERY), any(LocalDate.class), eq(OrderStatus.CANCELLED)
        )).thenReturn(3L);

        // Lunes 2026-05-04 13:59 America/Santiago
        DeliverySlotService service = buildServiceAt(2026, 5, 4, 13, 59);
        DeliverySlotsResponse response = service.getAvailableSlots();

        assertThat(response.sameDayCutoffPassed()).isFalse();
        assertThat(response.slots()).hasSize(6);
        assertThat(response.slots().getFirst().date()).isEqualTo(LocalDate.of(2026, 5, 4));
        assertThat(response.slots().getFirst().sameDay()).isTrue();
        assertThat(response.slots().getFirst().remainingSlots()).isEqualTo(27);
        assertThat(response.slots().get(1).date()).isEqualTo(LocalDate.of(2026, 5, 6)); // Miércoles
    }

    @Test
    void mondayAt1400BlocksSameDayAndMovesToWednesday() {
        when(orderRepository.countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
            eq(DeliveryType.DELIVERY), any(LocalDate.class), eq(OrderStatus.CANCELLED)
        )).thenReturn(0L);

        // Lunes 2026-05-04 14:00 America/Santiago
        DeliverySlotService service = buildServiceAt(2026, 5, 4, 14, 0);
        DeliverySlotsResponse response = service.getAvailableSlots();

        assertThat(response.sameDayCutoffPassed()).isTrue();
        assertThat(response.slots()).hasSize(6);
        assertThat(response.slots().getFirst().date()).isEqualTo(LocalDate.of(2026, 5, 6)); // Miércoles
        assertThat(response.slots().getFirst().sameDay()).isFalse();
    }

    @Test
    void mondayAt1530BlocksSameDayAndRejectsMondayValidation() {
        when(orderRepository.countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
            eq(DeliveryType.DELIVERY), any(LocalDate.class), eq(OrderStatus.CANCELLED)
        )).thenReturn(0L);

        // Lunes 2026-05-04 15:30 America/Santiago
        DeliverySlotService service = buildServiceAt(2026, 5, 4, 15, 30);

        assertThatThrownBy(() -> service.validateDeliveryDate(LocalDate.of(2026, 5, 4), DeliveryType.DELIVERY))
            .isInstanceOf(BusinessValidationException.class)
            .hasMessageContaining("14:00");

        // Miércoles es válido
        service.validateDeliveryDate(LocalDate.of(2026, 5, 6), DeliveryType.DELIVERY);
    }

    @Test
    void fridayAfter1400MovesToNextMonday() {
        when(orderRepository.countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
            eq(DeliveryType.DELIVERY), any(LocalDate.class), eq(OrderStatus.CANCELLED)
        )).thenReturn(0L);

        // Viernes 2026-05-08 14:05 America/Santiago
        DeliverySlotService service = buildServiceAt(2026, 5, 8, 14, 5);
        DeliverySlotsResponse response = service.getAvailableSlots();

        assertThat(response.slots().getFirst().date()).isEqualTo(LocalDate.of(2026, 5, 11)); // Lunes siguiente
    }

    @Test
    void nonDeliveryDayReturnsNextSixMonWedFriSlots() {
        when(orderRepository.countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
            eq(DeliveryType.DELIVERY), any(LocalDate.class), eq(OrderStatus.CANCELLED)
        )).thenReturn(0L);

        // Sábado 2026-05-09 11:00 America/Santiago
        DeliverySlotService service = buildServiceAt(2026, 5, 9, 11, 0);
        DeliverySlotsResponse response = service.getAvailableSlots();

        assertThat(response.sameDayCutoffPassed()).isFalse();
        assertThat(response.slots()).hasSize(6);
        List<DayOfWeek> days = response.slots().stream()
            .map(s -> s.date().getDayOfWeek())
            .toList();
        assertThat(days).containsExactly(
            DayOfWeek.MONDAY,
            DayOfWeek.WEDNESDAY,
            DayOfWeek.FRIDAY,
            DayOfWeek.MONDAY,
            DayOfWeek.WEDNESDAY,
            DayOfWeek.FRIDAY
        );

        // Martes rechazado para DELIVERY, pero aceptado para STORE_PICKUP
        LocalDate tuesday = LocalDate.of(2026, 5, 12);
        assertThatThrownBy(() -> service.validateDeliveryDate(tuesday, DeliveryType.DELIVERY))
            .isInstanceOf(BusinessValidationException.class);
        service.validateDeliveryDate(tuesday, DeliveryType.STORE_PICKUP);
    }
}
