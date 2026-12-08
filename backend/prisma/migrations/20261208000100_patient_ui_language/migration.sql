ALTER TABLE "User" ADD COLUMN "uiLanguage" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_ui_language_check" CHECK ("uiLanguage" IN ('en', 'hi'));
