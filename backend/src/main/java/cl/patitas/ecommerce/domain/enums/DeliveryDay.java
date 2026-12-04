package cl.patitas.ecommerce.domain.enums;

import java.time.DayOfWeek;

public enum DeliveryDay {
    MONDAY(DayOfWeek.MONDAY, "Lunes"),
    WEDNESDAY(DayOfWeek.WEDNESDAY, "Miércoles"),
    FRIDAY(DayOfWeek.FRIDAY, "Viernes");

    private final DayOfWeek dayOfWeek;
    private final String spanishName;

    DeliveryDay(DayOfWeek dayOfWeek, String spanishName) {
        this.dayOfWeek = dayOfWeek;
        this.spanishName = spanishName;
    }

    public DayOfWeek getDayOfWeek() {
        return dayOfWeek;
    }

    public String getSpanishName() {
        return spanishName;
    }

    public static DeliveryDay fromDayOfWeek(DayOfWeek dayOfWeek) {
        return switch (dayOfWeek) {
            case MONDAY -> MONDAY;
            case WEDNESDAY -> WEDNESDAY;
            case FRIDAY -> FRIDAY;
            default -> MONDAY;
        };
    }
}
