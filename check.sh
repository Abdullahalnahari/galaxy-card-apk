#!/data/data/com.termux/files/usr/bin/bash
# فحص سريع لملفات المشروع
echo "═══════════════════════════════════════"
echo "  🔍 فحص مشروع Galaxy Card Generator"
echo "═══════════════════════════════════════"

BAD=0

# فحص علامات heredoc
echo ""
echo "→ فحص علامات __JS_END__ أو EOF المدسوسة:"
FOUND=$(grep -rln "^__JS_END__$\|^EOF$" src/ 2>/dev/null)
if [ -n "$FOUND" ]; then
  echo "  ❌ وجدت في:"
  echo "$FOUND" | while read f; do
    echo "     • $f ($(grep -c '^__JS_END__$\|^EOF$' "$f") سطر)"
  done
  BAD=1
else
  echo "  ✓ نظيف"
fi

# فحص عدد أسطر كل ملف
echo ""
echo "→ عدد الأسطر:"
for f in $(find src -name "*.js" | sort); do
  LINES=$(wc -l < "$f")
  if [ "$LINES" -lt 3 ]; then
    echo "  ⚠️  $f ($LINES سطر — مشتبه به)"
    BAD=1
  else
    echo "  ✓  $f ($LINES سطر)"
  fi
done

echo ""
echo "═══════════════════════════════════════"
if [ "$BAD" -eq 0 ]; then
  echo "  ✅ كل شيء سليم — جاهز للتشغيل"
else
  echo "  ⚠️  توجد مشاكل — أصلحها قبل التشغيل"
fi
echo "═══════════════════════════════════════"
