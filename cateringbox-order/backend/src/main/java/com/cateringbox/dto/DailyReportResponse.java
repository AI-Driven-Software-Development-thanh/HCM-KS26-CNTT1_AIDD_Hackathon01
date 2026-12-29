package com.cateringbox.dto;

public record DailyReportResponse(
    String date,
    int deliveredOrderCount,
    int totalDeliveredBoxes,
    int totalDailyLimit,
    int fillRatePercent,
    long totalRevenue
) {}
