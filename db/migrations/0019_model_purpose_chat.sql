-- المرحلة 12: الشات بقى وظيفة من وظايف الموديل.
-- ملاحظة مهمة (اتأكدت من قاعدة الإنتاج 21 ديسمبر 2026 من SQL Editor على مشروع study-app):
-- القيد على الإنتاج أصلاً فيه chat، وبيسمح بـ: ocr, ocr2, gen, quiz, chat, chat_assistant, reserve.
-- فالمفروض مفيش ALTER هناك. الملف ده بيظبط المحلي على نفس القايمة بالظبط،
-- ولو حد شغّله على الإنتاج تاني هيكتب نفس القيد مش هيضيّع قيم.
alter table model_usage drop constraint if exists model_usage_purpose_check;
alter table model_usage
  add constraint model_usage_purpose_check
  check (purpose in ('ocr','ocr2','gen','quiz','chat','chat_assistant','reserve'));
