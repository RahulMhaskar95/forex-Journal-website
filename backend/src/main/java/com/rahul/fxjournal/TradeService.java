package com.rahul.fxjournal;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.util.List;

@Service
public class TradeService {
    private final TradeRepository repo;
    public TradeService(TradeRepository repo) { this.repo = repo; }

    public List<Trade> list(String pair) { return pair == null ? repo.findAll() : repo.findByPairIgnoreCase(pair); }

    @Transactional public Trade create(Trade t) { return repo.save(t); }

    @Transactional public Trade update(Long id, Trade t) {
        if (!repo.existsById(id)) throw notFound(id);
        t.setId(id); return repo.save(t);
    }

    @Transactional public void delete(Long id) {
        if (!repo.existsById(id)) throw notFound(id);
        repo.deleteById(id);
    }

    /** pip size: 0.01 for JPY-quoted pairs, else 0.0001 (mirrors calculator.js). */
    public static BigDecimal pipSize(String pair) { return pair.endsWith("JPY") ? new BigDecimal("0.01") : new BigDecimal("0.0001"); }

    private ResponseStatusException notFound(Long id) { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Trade " + id + " not found"); }
}
