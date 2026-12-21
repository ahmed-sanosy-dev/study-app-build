// شارات حالة المحاضرة في مكان واحد، عشان كل الشاشات تقول نفس الكلام
export const SOURCE_STATUS = {
  uploaded: { label: 'مرفوعة', badge: 'badge--warn' },
  extracting: { label: 'بتتقرا', badge: 'badge--warn' },
  extracted: { label: 'جاهزة', badge: 'badge--ok' },
  ocr_needed: { label: 'صور بدون نص', badge: 'badge--warn' },
  failed: { label: 'فشلت', badge: 'badge--danger' },
};

export function statusOf(status, emptyPages) {
  // «جاهزة» بس لما كل الصفحات فيها نص. صفحة واحدة صور كفاية إن الشارة تقول الحقيقة.
  if (status === 'extracted' && Number(emptyPages) > 0) {
    return { label: 'فيها صفحات صور', badge: 'badge--warn' };
  }
  return SOURCE_STATUS[status] || SOURCE_STATUS.uploaded;
}
