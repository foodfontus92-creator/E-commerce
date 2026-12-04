package cl.patitas.ecommerce.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.ZoneId;

@Configuration
public class ClockConfig {

    public static final ZoneId SANTIAGO_ZONE = ZoneId.of("America/Santiago");

    @Bean
    public Clock santiagoClock() {
        return Clock.system(SANTIAGO_ZONE);
    }
}
