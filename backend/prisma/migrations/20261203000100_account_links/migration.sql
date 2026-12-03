CREATE TABLE "AccountLink" (
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "purpose" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "digest" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY ("userId", "purpose")
);
CREATE UNIQUE INDEX "AccountLink_digest_key" ON "AccountLink"("digest");
