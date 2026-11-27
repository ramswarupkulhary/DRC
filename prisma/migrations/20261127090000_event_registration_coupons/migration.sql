ALTER TABLE "EventRegistration"
ADD COLUMN "couponId" TEXT,
ADD COLUMN "couponCode" TEXT,
ADD COLUMN "couponDiscount" INTEGER NOT NULL DEFAULT 0;