package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.dto.DeliveryDtos.DeliverySlotDto;
import cl.patitas.ecommerce.dto.DeliveryDtos.DeliverySlotsResponse;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class DeliverySlotService {

    public static final LocalTime CUTOFF_TIME = LocalTime.of(14, 0);
    public static final Set<DayOfWeek> DELIVERY_DAYS = Set.of(
        DayOfWeek.MONDAY,
        DayOfWeek.WEDNESDAY,
        DayOfWeek.FRIDAY
    );
    private static final int SLOTS_COUNT = 6;
    private static final Locale ES_CL = Locale.forLanguageTag("es-CL");

    private final Clock clock;
    private final OrderRepository orderRepository;
    private final DeliveryProperties deliveryProperties;
    private final TenantRepository tenantRepository;

    public DeliverySlotService(
        Clock clock,
        OrderRepository orderRepository,
        DeliveryProperties deliveryProperties
    ) {
        this(clock, orderRepository, deliveryProperties, null);
    }

    @Autowired
    public DeliverySlotService(
        Clock clock,
        OrderRepository orderRepository,
        DeliveryProperties deliveryProperties,
        TenantRepository tenantRepository
    ) {
        this.clock = clock;
        this.orderRepository = orderRepository;
        this.deliveryProperties = deliveryProperties;
        this.tenantRepository = tenantRepository;
    }

    private record TenantDeliverySchedule(Set<DayOfWeek> days, String label) {}

    private TenantDeliverySchedule resolveTenantSchedule(Long tenantId) {
        if (tenantRepository == null || tenantId == null) {
            return new TenantDeliverySchedule(DELIVERY_DAYS, "Lun / Mié / Vie");
        }
        Tenant tenant = tenantRepository.findById(tenantId).orElse(null);
        if (tenant == null) {
            return new TenantDeliverySchedule(DELIVERY_DAYS, "Lun / Mié / Vie");
        }
        Set<DayOfWeek> days = parseDeliveryDays(tenant.getDeliveryDaysOfWeek());
        String label = (tenant.getDeliveryDaysLabel() != null && !tenant.getDeliveryDaysLabel().isBlank())
            ? tenant.getDeliveryDaysLabel().trim()
            : "Lun / Mié / Vie";
        return new TenantDeliverySchedule(days, label);
    }

    public static Set<DayOfWeek> parseDeliveryDays(String raw) {
        if (raw == null || raw.isBlank()) {
            return DELIVERY_DAYS;
        }
        Set<DayOfWeek> parsed = EnumSet.noneOf(DayOfWeek.class);
        for (String token : raw.split(",")) {
            String trimmed = token.trim();
            if (trimmed.isEmpty()) continue;
            try {
                int iso = Integer.parseInt(trimmed);
                if (iso >= 1 && iso <= 7) {
                    parsed.add(DayOfWeek.of(iso));
                }
            } catch (NumberFormatException ignored) {
                // Ignore malformed tokens
            }
        }
        return parsed.isEmpty() ? DELIVERY_DAYS : Set.copyOf(parsed);
    }

    @Transactional(readOnly = true)
    public DeliverySlotsResponse getAvailableSlots() {
        ZonedDateTime nowSantiago = ZonedDateTime.now(clock).withZoneSameInstant(ClockConfig.SANTIAGO_ZONE);
        LocalDate today = nowSantiago.toLocalDate();
        LocalTime nowTime = nowSantiago.toLocalTime();
        Long tenantId = TenantContext.requireTenantId();
        TenantDeliverySchedule schedule = resolveTenantSchedule(tenantId);
        Set<DayOfWeek> activeDays = schedule.days();

        boolean isDeliveryDayToday = activeDays.contains(today.getDayOfWeek());
        boolean cutoffPassedForToday = isDeliveryDayToday && !nowTime.isBefore(CUTOFF_TIME);

        // Si hoy es día de reparto activo y aún es antes de las 14:00, se habilita hoy.
        // Si es >= 14:00 o no es día de reparto, la búsqueda comienza desde mañana.
        LocalDate cursor = (isDeliveryDayToday && !cutoffPassedForToday)
            ? today
            : today.plusDays(1);

        List<DeliverySlotDto> slots = new ArrayList<>(SLOTS_COUNT);
        int maxSlots = deliveryProperties.maxDailySlots();

        while (slots.size() < SLOTS_COUNT) {
            if (activeDays.contains(cursor.getDayOfWeek())) {
                long booked = orderRepository.countByTenantIdAndDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
                    tenantId,
                    DeliveryType.DELIVERY,
                    cursor,
                    OrderStatus.CANCELLED
                );
                int remaining = Math.max(0, maxSlots - (int) booked);
                String dayNameEs = capitalize(cursor.getDayOfWeek().getDisplayName(TextStyle.FULL, ES_CL));
                String labelEs = formatSpanishDateLabel(cursor, today, dayNameEs);

                slots.add(new DeliverySlotDto(
                    cursor,
                    dayNameEs,
                    labelEs,
                    deliveryProperties.timeWindow(),
                    remaining,
                    maxSlots,
                    cursor.equals(today)
                ));
            }
            cursor = cursor.plusDays(1);
        }

        String ruleSummary = cutoffPassedForToday
            ? "Corte de las 14:00 hrs cumplido para hoy. El próximo despacho disponible comienza el siguiente día de reparto (" + schedule.label() + ")."
            : "Despachos programados: " + schedule.label() + " (" + deliveryProperties.timeWindow() + " hrs). Pedidos antes de las 14:00 hrs en día de reparto salen el mismo día.";

        return new DeliverySlotsResponse(
            nowSantiago,
            "14:00",
            cutoffPassedForToday,
            ruleSummary,
            slots
        );
    }

    @Transactional(readOnly = true)
    public void validateDeliveryDate(LocalDate requestedDate, DeliveryType deliveryType) {
        if (requestedDate == null) {
            throw new BusinessValidationException("Debes seleccionar una fecha de entrega o retiro.");
        }

        ZonedDateTime nowSantiago = ZonedDateTime.now(clock).withZoneSameInstant(ClockConfig.SANTIAGO_ZONE);
        LocalDate today = nowSantiago.toLocalDate();

        if (deliveryType == DeliveryType.STORE_PICKUP) {
            if (requestedDate.isBefore(today)) {
                throw new BusinessValidationException("La fecha de retiro en tienda no puede ser anterior a hoy.");
            }
            return;
        }

        Long tenantId = TenantContext.requireTenantId();
        TenantDeliverySchedule schedule = resolveTenantSchedule(tenantId);
        if (!schedule.days().contains(requestedDate.getDayOfWeek())) {
            throw new BusinessValidationException(
                "Los despachos a domicilio se realizan únicamente los días habilitados (" + schedule.label() + ")."
            );
        }

        DeliverySlotsResponse slotsResponse = getAvailableSlots();
        DeliverySlotDto matchingSlot = slotsResponse.slots().stream()
            .filter(slot -> slot.date().equals(requestedDate))
            .findFirst()
            .orElseThrow(() -> new BusinessValidationException(
                "La fecha seleccionada (" + requestedDate + ") no está habilitada según la ventana de corte de las 14:00 hrs."
            ));

        if (matchingSlot.remainingSlots() <= 0) {
            throw new BusinessValidationException(
                "No quedan cupos de despacho disponibles para el " + matchingSlot.labelEs() + "."
            );
        }
    }

    public String formatDayHeader(LocalDate date) {
        ZonedDateTime nowSantiago = ZonedDateTime.now(clock).withZoneSameInstant(ClockConfig.SANTIAGO_ZONE);
        String dayNameEs = capitalize(date.getDayOfWeek().getDisplayName(TextStyle.FULL, ES_CL));
        return formatSpanishDateLabel(date, nowSantiago.toLocalDate(), dayNameEs);
    }

    private String formatSpanishDateLabel(LocalDate date, LocalDate today, String dayNameEs) {
        String monthEs = date.getMonth().getDisplayName(TextStyle.FULL, ES_CL);
        String base = dayNameEs + " " + date.getDayOfMonth() + " de " + capitalize(monthEs);
        if (date.equals(today)) {
            return "Hoy, " + base;
        }
        if (date.equals(today.plusDays(1))) {
            return "Mañana, " + base;
        }
        return base;
    }

    private String capitalize(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        return value.substring(0, 1).toUpperCase(ES_CL) + value.substring(1);
    }
}
