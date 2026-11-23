export interface DailyRevenuePctItem {
      sale_date: string;
      revenue: number;
      pct_change: number;
}

export interface PctChangeStats {
      mean: number;
      max: DailyRevenuePctItem | null;
      min: DailyRevenuePctItem | null;
      posChangeCount: number;
      negChangeCount: number;
      aboveAvgCount: number;
      belowAvgCount: number;
      equalAvgCount: number;
      upperClusterMean: number; // Average of all days > mean
      lowerClusterMean: number; // Average of all days < mean
}

export function analyzePctChanges(items: DailyRevenuePctItem[]): PctChangeStats {
      // Skip index 0 (artificial 0% baseline) so it doesn't skew averages or min/max
      const activeDays = items.slice(1);

      if (activeDays.length === 0) {
            return {
                  mean: 0,
                  max: null,
                  min: null,
                  posChangeCount: 0,
                  negChangeCount: 0,
                  aboveAvgCount: 0,
                  belowAvgCount: 0,
                  equalAvgCount: 0,
                  upperClusterMean: 0,
                  lowerClusterMean: 0,
            };
      }

      let totalSum = 0;
      let maxDay = activeDays[0];
      let minDay = activeDays[0];

      // Pass 1: Find overall mean, max day, and min day
      for (const day of activeDays) {
            const val = Number(day.pct_change);
            totalSum += val;

            if (val > Number(maxDay.pct_change)) maxDay = day;
            if (val < Number(minDay.pct_change)) minDay = day;
      }

      const rawMean = totalSum / activeDays.length;

      // Pass 2: Split into upper (> mean) and lower (< mean) clusters
      let upperSum = 0;
      let upperCount = 0;
      let lowerSum = 0;
      let lowerCount = 0;
      let equalCount = 0;
      let posCount = 0;
      let negCount = 0;

      for (const day of activeDays) {
            const val = Number(day.pct_change);

            if (val > 0) { posCount++ }
            if (val < 0) { negCount++ }

            if (val > rawMean) {
                  upperSum += val;
                  upperCount++;
            } else if (val < rawMean) {
                  lowerSum += val;
                  lowerCount++;
            } else {
                  equalCount++;
            }
      }

      const round2 = (num: number) => Number(num.toFixed(2));

      return {
            mean: round2(rawMean),
            max: maxDay,
            min: minDay,
            posChangeCount: posCount,
            negChangeCount: negCount,
            aboveAvgCount: upperCount,
            belowAvgCount: lowerCount,
            equalAvgCount: equalCount,
            upperClusterMean: upperCount > 0 ? round2(upperSum / upperCount) : 0,
            lowerClusterMean: lowerCount > 0 ? round2(lowerSum / lowerCount) : 0,
      };
}
