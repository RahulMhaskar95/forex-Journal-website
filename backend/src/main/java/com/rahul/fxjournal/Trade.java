package com.rahul.fxjournal;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/** JPA entity; BigDecimal avoids floating-point error in price math. Table: trades (MySQL). */
@Getter @Setter
@Entity @Table(name = "trades", indexes = @Index(columnList = "pair"))
public class Trade {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @NotBlank @Pattern(regexp = "[A-Z]{6}") private String pair;
    @NotBlank @Pattern(regexp = "buy|sell") private String side;
    @NotNull @Positive @Column(precision = 12, scale = 5) private BigDecimal entry;
    @NotNull @Positive @Column(name = "exit_price", precision = 12, scale = 5) private BigDecimal exit;
    @NotNull @Positive @Column(precision = 12, scale = 5) private BigDecimal sl;
    @NotNull @Positive @Column(precision = 8, scale = 2) private BigDecimal lots;
    @NotNull private LocalDateTime date;
    private String strategy;
    @Size(max = 200) private String notes;
}
