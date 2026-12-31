-- Existing links remain open until a host sets their booking dates.
ALTER TABLE "EventType"
  ADD COLUMN "fromDate" date,
  ADD COLUMN "toDate" date,
  ADD CONSTRAINT booking_window CHECK (
    ("fromDate" IS NULL AND "toDate" IS NULL) OR
    ("fromDate" IS NOT NULL AND "toDate" IS NOT NULL AND "fromDate" <= "toDate")
  );
