ALTER TABLE "ApiToken" ADD COLUMN "calendarOnly" BOOLEAN NOT NULL DEFAULT false CHECK ("calendarOnly" IN (0,1) AND ("calendarOnly" = 0 OR "writable" = 0));
