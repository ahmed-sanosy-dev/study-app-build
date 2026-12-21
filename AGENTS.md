<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## غير متحقق لحد الآن (المرحلة 12)
- التزام الموديل بصيغة المراجع `[اسم المحاضرة — صفحة N]` في الشات على المكتبة: مفيش مفتاح موديل في الساندبوكس، فالمسار ده ماتجربش بحقيقة.
- الفشل آمن: لو الموديل مكتبش المرجع، مطابقة المراجع بترجع صفر مراجع (متجرب على 5 حالات، منها رقم صفحة مش موجود وصفحة موجودة بس مش من المقاطع المرسلة). يعني أسوأ حالة إجابة من غير شرائح مراجع، ومستحيل مرجع مخترع.
- أول حاجة تتحقق على النشر: سؤال حقيقي على المكتبة، والتأكد إن الشرائح جاية من الرد.

## SIGBUS في البناء = استيراد WASM ثابت

`⨯ Next.js build worker exited with code: null and signal: SIGBUS` عند «Collecting page data»
مش قيد ذاكرة في الصندوق. معناه إن route أو مكوّن بيستورد موديول بيجهّز WASM **لحظة الاستيراد**
(`mupdf`, `tesseract.js`, `pdfjs`) استيراد ثابت. المرحلة دي بتقرا كل الـroutes، فأول استيراد
بيقفل العملية.

الإصلاح: استيراد وقت الحاجة جوه الدالة — `const { ocrPage } = await import('../../lib/ocr.js')`.
نفس القاعدة للـrender: أي صفحة بتستورد (مباشرة أو عبر server action) سلسلة الـPDF/OCR هتعلّق
من غير أي خطأ، لأن الـWASM بيتجهّز في الـrender.

## متشغّلش build وسيرفر التطوير شغال

`next build` بيكتب في نفس `.next` اللي سيرفر `next dev` بيخدم منه، فالسيرفر يبدأ يرمي
`Cannot find module './vendor-chunks/@supabase.js'` ويرجّع 500 بهيكل HTML خام من غير CSS.
لو حصل: وقّف السيرفر، `rm -rf .next`، وشغّله تاني. وقبل أي لقطة اتأكد من `status === 200`
ومن إن الستايل اتطبق (`getComputedStyle` على `.card` ترجّع `border-radius` مش صفر).
