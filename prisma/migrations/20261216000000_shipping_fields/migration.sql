-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "requestHash" TEXT,
ADD COLUMN     "shippingDaysMax" INTEGER,
ADD COLUMN     "shippingDaysMin" INTEGER,
ADD COLUMN     "shippingProvider" TEXT,
ADD COLUMN     "shippingService" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "heightMm" INTEGER,
ADD COLUMN     "lengthMm" INTEGER,
ADD COLUMN     "weightGrams" INTEGER,
ADD COLUMN     "widthMm" INTEGER;
