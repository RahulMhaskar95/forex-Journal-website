package com.rahul.fxjournal;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TradeServiceTest {
    @Mock TradeRepository repo;
    @InjectMocks TradeService service;

    @Test void jpyPairsUseTwoDecimalPip() { assertEquals(new BigDecimal("0.01"), TradeService.pipSize("USDJPY")); }
    @Test void standardPairsUseFourDecimalPip() { assertEquals(new BigDecimal("0.0001"), TradeService.pipSize("EURUSD")); }

    @Test void createPersistsTrade() {
        Trade t = new Trade(); when(repo.save(t)).thenReturn(t);
        assertSame(t, service.create(t));
    }

    @Test void updateUnknownIdReturnsNotFound() {
        when(repo.existsById(9L)).thenReturn(false);
        assertThrows(ResponseStatusException.class, () -> service.update(9L, new Trade()));
        verify(repo, never()).save(any());
    }

    @Test void deleteExistingTradeRemovesIt() {
        when(repo.existsById(1L)).thenReturn(true);
        service.delete(1L);
        verify(repo).deleteById(1L);
    }
}
