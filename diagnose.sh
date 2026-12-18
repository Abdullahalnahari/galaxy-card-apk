#!/bin/bash
echo "═══════════════════════════════════════════════════"
echo "  🔍 تقرير تشخيصي شامل"
echo "═══════════════════════════════════════════════════"
echo ""

# 1. Files check
echo "▶ 1. الملفات الأساسية:"
files=(
  "src/main.js"
  "src/style.css"
  "src/core/state.js"
  "src/core/storage.js"
  "src/core/design-store.js"
  "src/ui/toast.js"
  "src/ui/splash.js"
  "src/features/auth/auth-screen.js"
  "src/features/auth/license.js"
  "src/features/auth/login-form.js"
  "src/features/auth/keygen-panel.js"
  "src/features/router/router-screen.js"
  "src/features/router/connection-logic.js"
  "src/features/dashboard/dashboard-screen.js"
  "src/features/dashboard/sidebar.js"
  "src/features/dashboard/overview-tab.js"
  "src/features/dashboard/saved-tab.js"
  "src/features/dashboard/logs-tab.js"
  "src/features/dashboard/system-tab.js"
  "src/features/dashboard/interfaces-tab.js"
  "src/features/dashboard/vouchers-tab.js"
  "src/features/dashboard/sales-tab.js"
  "src/features/dashboard/users-tab.js"
  "src/features/dashboard/backup-tab.js"
  "src/features/profiles/profiles-tab.js"
  "src/features/generator/generator-tab.js"
  "src/features/generator/generator-logic.js"
  "src/features/generator/pdf-builder.js"
  "src/features/generator/progress-overlay.js"
  "src/features/designer/designer-tab.js"
)

MISSING=0
for f in "${files[@]}"; do
  if [ -f "$f" ]; then
    LINES=$(wc -l < "$f")
    printf "  ✓ %-55s (%d)\n" "$f" "$LINES"
  else
    printf "  ✗ %-55s مفقود\n" "$f"
    MISSING=$((MISSING + 1))
  fi
done

echo ""
echo "▶ 2. بقايا أوامر مدسوسة (يجب أن تكون 0):"
BAD=$(grep -rl "EOF\|__JS_END__\|DESIGNER_JS_XYZ\|PROFILES_JS_XYZ\|GL_JS_END\|PT_JS_END" src/ 2>/dev/null)
if [ -z "$BAD" ]; then
  echo "  ✓ نظيف تماماً"
else
  echo "  ✗ ملفات بها بقايا:"
  echo "$BAD" | while read f; do
    echo "     • $f"
    grep -n "EOF\|__JS_END__\|DESIGNER_JS_XYZ\|PROFILES_JS_XYZ" "$f" | head -3
  done
fi

echo ""
echo "▶ 3. فحص Syntax لكل ملف (Node.js):"
SYNTAX_BAD=0
for f in $(find src -name "*.js" | sort); do
  if node --check "$f" 2>/dev/null; then
    :
  else
    echo "  ✗ خطأ في: $f"
    node --check "$f" 2>&1 | head -3
    SYNTAX_BAD=$((SYNTAX_BAD + 1))
  fi
done
if [ "$SYNTAX_BAD" -eq 0 ]; then
  echo "  ✓ جميع الملفات سليمة"
fi

echo ""
echo "▶ 4. Backend health:"
if curl -s --max-time 3 http://localhost:3000/api/health 2>/dev/null | grep -q "ok"; then
  echo "  ✓ Backend يعمل"
else
  echo "  ⚠ Backend لا يعمل (شغل: cd backend && node server.js)"
fi

echo ""
echo "▶ 5. Vite dev server:"
if curl -s --max-time 3 http://localhost:5173 2>/dev/null | grep -q "html"; then
  echo "  ✓ Vite يعمل على 5173"
else
  echo "  ⚠ Vite لا يعمل (شغل: npm run dev)"
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "  ملخص:"
echo "  - ملفات مفقودة: $MISSING"
echo "  - أخطاء syntax: $SYNTAX_BAD"
echo "═══════════════════════════════════════════════════"
