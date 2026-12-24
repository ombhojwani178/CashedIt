package com.cashedit.cashedit.config;

import java.time.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;

@Configuration
public class FinanceClock {
    @Bean
    public Clock applicationClock(@Value("${cashed.zone:Asia/Kolkata}") String zone) {
        return Clock.system(ZoneId.of(zone));
    }
}
