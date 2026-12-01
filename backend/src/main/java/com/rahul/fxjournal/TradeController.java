package com.rahul.fxjournal;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** REST contract consumed by js/api.js (RestRepo). CORS is open only for the GitHub Pages origin. */
@RestController
@RequestMapping("/api/v1/trades")
@CrossOrigin(origins = {"https://rahulmhaskar95.github.io", "http://localhost:5500"})
public class TradeController {
    private final TradeService service;
    public TradeController(TradeService service) { this.service = service; }

    @GetMapping public List<Trade> list(@RequestParam(required = false) String pair) { return service.list(pair); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Trade create(@Valid @RequestBody Trade t) { return service.create(t); }
    @PutMapping("/{id}") public Trade update(@PathVariable Long id, @Valid @RequestBody Trade t) { return service.update(id, t); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.delete(id); }
}
