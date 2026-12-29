package com.cateringbox.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class MealOrderServiceCalculationTest {
  @Test
  void addedFeeCharges100PercentForFirst10And90PercentFrom11th() {
    assertEquals(450_000, MealOrderService.calculateAddedFee(45_000, 10));
    assertEquals(652_500, MealOrderService.calculateAddedFee(45_000, 15));
    assertEquals(797_500, MealOrderService.calculateAddedFee(55_000, 15));
  }

  @Test
  void serviceFeeRoundsUpToThousandCapsAt150000AndWaivesAt30LateMinutes() {
    assertEquals(68_000, MealOrderService.calculateServiceFee(1_350_000, 0));
    assertEquals(62_000, MealOrderService.calculateServiceFee(1_224_000, 0));
    assertEquals(150_000, MealOrderService.calculateServiceFee(3_200_000, 0));
    assertEquals(68_000, MealOrderService.calculateServiceFee(1_350_000, 29));
    assertEquals(0, MealOrderService.calculateServiceFee(1_350_000, 30));
  }

  @Test
  void vatRoundsHalfUpToNearestThousand() {
    assertEquals(113_000, MealOrderService.calculateVatAmount(1_350_000, 68_000));
    assertEquals(112_000, MealOrderService.calculateVatAmount(1_400_000, 0));
    // 8% * 1,206,250 = 96,500 -> exact half-thousand rounds UP to 97,000
    assertEquals(97_000, MealOrderService.calculateVatAmount(1_206_250, 0));
    // 8% * 1,206,200 = 96,496 -> below half-thousand rounds DOWN to 96,000
    assertEquals(96_000, MealOrderService.calculateVatAmount(1_206_200, 0));
  }

  @Test
  void fillRateRoundsHalfUpToIntegerPercent() {
    assertEquals(40, MealOrderService.calculateFillRatePercent(100, 250));
    assertEquals(38, MealOrderService.calculateFillRatePercent(90, 240));
    assertEquals(0, MealOrderService.calculateFillRatePercent(0, 250));
  }
}
