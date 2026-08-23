-- CreateIndex (partial, UNIQUE)
-- ARCHITECTURE.md §3.3: "org rules override platform defaults per metric"
-- -- a resolution that's only well-defined if there's at most one rule per
-- scope per metric. Not expressible via Prisma's @@unique (needs a WHERE
-- clause), so hand-edited here per the convention at the top of schema.prisma.
CREATE UNIQUE INDEX "idx_alert_rules_org_metric" ON "alert_rules"("organization_id", "metric") WHERE "organization_id" IS NOT NULL;

-- CreateIndex (partial, UNIQUE)
-- Same guarantee for the platform-default row (organization_id IS NULL) --
-- exactly one default per metric.
CREATE UNIQUE INDEX "idx_alert_rules_default_metric" ON "alert_rules"("metric") WHERE "organization_id" IS NULL;
