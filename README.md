# Physics Prompt Studio

تطبيق ويب ثابت وحتمي (deterministic) لتوليد برومبتات صور واقعية **مخصصة لـ ChatGPT Images فقط**، مع هندسة كاميرا، إضاءة فيزيائية، قيود سياقية، ومحاكاة معالجة لاحقة محلية داخل المتصفح.

## Target Lock — ChatGPT فقط

- الوجهة الوحيدة للمخرجات هي **ChatGPT / ChatGPT Images**.
- لا توجد خيارات Target لـ Codex أو OpenAI API أو أي منصة صور أخرى في الواجهة.
- `core/prompt-optimizer.js` يقفل `target_surface` داخليًا على `chatgpt` حتى لو حاول استدعاء برمجي تمرير target آخر.
- البرومبتات تستخدم تعليمات طبيعية مباشرة يمكن لصقها في ChatGPT، بدون معاملات خاصة بـ Midjourney أو Stable Diffusion مثل CFG / sampler / steps / model IDs.
- الهدف هو تحسين فهم ChatGPT للمشهد والهوية والهندسة والإضاءة والمواد، وليس إنتاج Prompt عام يحاول إرضاء عدة محركات في الوقت نفسه.

## Qwen Local Control (Experimental)

Qwen Local Control lives on the `qwen-local-control` branch only.
It is not merged into `main` and is not deployed to Vercel.
It requires local Ollama and is not a dependency of the core engine.

## المسار الكامل

1. **index.html** — استوديو المشاهد العامة لبناء Prompt جاهز لـ ChatGPT Images، مع فلترة ديناميكية للمكان والملابس وتسريحة الشعر والوضعية والزاوية والإضاءة والكاميرا والتأطير.
2. **car-selfie.html** — استوديو سيارات كامل (داخل/خارج) يستخدم نفس مولد الصور الأساسي الموجه إلى ChatGPT، مع فحص الواقعية ورفع ومعالجة الصور محليًا.

## توليد البرومبت

- يبني **23 قسمًا قانونيًا بالترتيب نفسه** في كل Prompt، بما فيها `[USER CONSTRAINTS]` التي تحمل نص المستخدم أو عبارة واضحة بعدم وجود قيود إضافية.
- يشمل هندسة الكاميرا، الإضاءة الفيزيائية، فيزياء العدسة، الواقعية البيولوجية، metadata متسقة مع الكاميرا المختارة، والتحقق النهائي.
- قفل الشعر مدمج داخل `[IDENTITY / SUBJECT]`: التسريحة تغيّر الاتجاه/الفرق/clumping فقط ولا تغيّر طول الشعر أو كثافته أو خطه.
- القيد الثقافي السعودي مدمج داخل `[SCENE]` عندما يكون المكان سعوديًا، ولا يُفرض على مشهد غير سعودي.
- نشاط الخلفية حتمي وواضح ويخضع لتوافق المكان والسياق؛ المشاهد الخاصة والهادئة تمنع النشاط غير المنطقي.
- المخرجات حتمية: نفس المدخلات تنتج نفس البرومبت، ونفس Seed يعيد نفس حالة المشهد العشوائي.

## الكتالوجات

الواجهة تبني خياراتها من كتالوجات المواقع والملابس والأطقم الكاملة وتسريحات الشعر والوضعيات والزوايا والإضاءة والكاميرات والتأطير، إضافة إلى الكتالوجات الموسعة ومشاهد الالتقاط المتخصصة. لا تُكرر البيانات الثابتة داخل HTML.

## التحقق

- `validateGeneratedPrompt()` يتحقق من وجود الأقسام الـ23، ترتيبها، عدم تكرارها، وعدم فراغها، ثم يفحص الكلمات الحرجة داخل الأقسام المناسبة.
- `validateRealism()` يرفض عبارات التجميل/الواقعية الزائفة عندما تكون توجيهًا إيجابيًا، ولا يعاقب العبارة نفسها إذا كانت منفية صراحة مثل `no studio lighting`.
- `core/scene-compatibility.js` يوفّر فحص نزاهة لمراجع profiles ويكشف القيم الميتة أو غير الموجودة.
- اختبارات Target Lock تمنع إعادة إدخال خيارات منصات أخرى إلى واجهة ChatGPT أو إلى `target_surface`.

## المعالجة اللاحقة

`core/photo-post-processing.js` يوفر ضوضاء مستشعر حتمية حسب ISO والـseed، vignetting، chromatic aberration، JPEG artifacts، HDR halo، white-balance drift وتقليل الحدة. المعالجة تتم محليًا ولا تستدعي API خارجيًا.

استوديو السيارات يوفّر Preset لـ Xiaomi 15 Ultra وiPhone 15 Pro Max، ISO تلقائي/يدوي، Seed، JPEG Quality، معاينة Original/Processed وتنزيل الصورة المعالجة. التبديل بين داخل/خارج يخفي الحقول غير المناسبة ويعيد الوضعية الخاصة بالوضع الجديد إلى default.

## البنية

- `core/prompt-generator.js` — المولد الرئيسي وفاحصا البنية والواقعية لبرومبتات الصور الموجهة إلى ChatGPT.
- `core/prompt-optimizer.js` — محسّن البرومبتات الموجودة مع Target ثابت على ChatGPT.
- `core/scene-builder.js` — الكتالوجات الأساسية والأطقم والشعر.
- `core/expanded-catalogs.js` — كتالوجات موسعة.
- `core/scene-compatibility.js` — توافق المشهد وفحص نزاهة profiles.
- `core/scene-type-expansion.js` — مشاهد متخصصة وmetadata للفلترة.
- `core/automatic-scene-description.js` — وصف تلقائي للمشهد المتخصص.
- `core/saudi-location-lock.js` — قيد المواقع السعودية ومنع اختراع المعالم.
- `core/realistic-image-generator.js` — الواقعية السياقية ونشاط الخلفية.
- `core/photo-post-processing.js` — معالجة الصور الحتمية محليًا.

## الاختبارات

```bash
npm test
```

يشغّل الأمر `node --check` على ملفات JavaScript الأساسية ثم جميع `tests/*.test.mjs`. يوجد اختبار نزاهة شامل للكتالوجات، profiles، مشاهد التوسعة، حقول الواجهة، شجرة الملفات، مصادر عدم الحتمية، وحصرية Target على ChatGPT.

## مبادئ التنفيذ

- لا يستخدم كود الإنتاج `Math.random()` أو `Date.now()` أو `new Date()` أو `performance.now()` لتوليد النتائج.
- زر المشهد العشوائي يولد Seed جديدًا عبر `crypto.getRandomValues()`، ونفس Seed مع نفس الكتالوجات يعطي الاختيارات نفسها.
- لا توجد استدعاءات API خارجية مطلوبة لتوليد البرومبت أو معالجة الصورة داخل استوديو السيارات.
- التعريض وISO وHDR لا تُعامل كمصادر ضوء فيزيائية.
- مؤثرات العدسة والمعالجة تهدف لمحاكاة سلوك فوتوغرافي معقول، لا للتحايل على كواشف أو أنظمة تصنيف.
- إضافة دعم لمنصة توليد أخرى مستقبلًا تتطلب قرارًا صريحًا وتغييرًا مقصودًا في Target Lock، وليست fallback تلقائيًا.


## Photographic realism — skill-informed prompt rules

The deterministic prompt engine adapts photographic and light-transport principles from the following upstream skills (not installed runtime packages):

- [Photoreal Stills](https://www.skills.sh/runware/runware-skills/photoreal-stills): ordinary candid moments, restrained color, camera-dependent imperfections and anti-plastic appearance.
- [Photography Director](https://www.skills.sh/immamdouhaboammar/designly/photography-director): optics, color temperature and material-specific light response. Studio rigs and portrait-lens defaults are deliberately excluded.
- [Three.js Lighting and GI](https://www.skills.sh/scottstts/threejs-awesome-graphics-agent-skills/threejs-lighting-and-gi): consistent sun direction, occluded bounce, practical emitters and reflections. No Three.js dependency or renderer is added.

`core/photographic-realism.js` classifies the resolved lighting description and generates context-specific rules. Full prompts retain 23 sections; ultra-short prompts reserve an atomic lighting cue alongside realism and jacket clauses within the 80-word cap. These are prompt instructions, not a numerical light simulation or guaranteed generated-image quality.


## Background, textile and unretouched facial realism

`core/surface-realism.js` adapts principles from [Manipulation Director](https://www.skills.sh/immamdouhaboammar/designly/manipulation-director) and [Composite Scene](https://www.skills.sh/runware/runware-skills/composite-scene) (shared perspective, scale, occlusion and integration); [3D Cloth Material](https://www.skills.sh/mengto/skills/3d-cloth-material) (fabric-specific texture, fold geometry, seam thickness and light response); [Character Consistency](https://www.skills.sh/runware/runware-skills/character-consistency), [Photoreal Stills](https://www.skills.sh/runware/runware-skills/photoreal-stills) and [PhotoCraft Images](https://www.skills.sh/dnviti/artcraft-skills/photocraft-images) (reference fidelity and avoiding cosmetic overprocessing). These are local prompt rules, not upstream tool installations, a renderer, an image validator or a guarantee of identity fidelity. The optional existing photo-post-processing tool is not removed. Full mode retains 23 sections; ultra-short reserves concise anti-filter, background and cloth cues while respecting the 80-word budget.


## Quality-first prompt mode

The default UI mode is `quality`; `full` retains the legacy diagnostic structure and `ultra-short` keeps the 80-word limit. The local `core/quality-prompt-compiler.js` organizes the resolved scene by subject, environment, action, optics, light and photographic appearance, merges duplicate sentences, and resolves recognized conflicting user clauses with an auditable removal report. It uses the current bedroom reference layout in preference to obsolete legacy placements. Inspired by the [Prompt Compiler](https://www.skills.sh/immamdouhaboammar/designly/prompt-compiler) and [Prompt Optimizer](https://www.skills.sh/github/awesome-copilot/prompt-optimizer) skills. No runtime AI or external skill package is installed; arbitrary semantic contradictions are not guaranteed to be detected. Programmatic default remains unchanged for compatibility.


## Reality-first geometric engine V2

`core/geometric-scene-engine.js` runs in the default Quality mode before final prompt compilation. It builds typed scene relationships, checks a simplified two-link arm-reach model, estimates diagonal-fit pinhole field of view from the selected equivalent focal length and aspect ratio, checks approximate framing span, records repairs, verifies the existing hand allocation, locks capture-compatible camera facing and retains the lighting-source profile. The diagnostics appear in the exported JSON and UI details. The arm geometry is explicitly an assumed adult planning model, not a biometric measurement. Mirror and third-person capture do not use the direct-selfie reach calculation. No mesh, image reconstruction, full-body IK, ray tracing or image-generation provider is introduced. Inspired by the documented [Control Camera Lenses](https://www.skills.sh/mengto/skills/control-camera-lenses), [Inverse Kinematics](https://www.skills.sh/rahulbachina/robotics-skills/inverse-kinematics), [Reference Reading](https://www.skills.sh/scottstts/threejs-awesome-graphics-agent-skills/threejs-reference-reading) and [Prompt Compiler](https://www.skills.sh/immamdouhaboammar/designly/prompt-compiler) principles. Legacy and compact modes retain their previous contracts.


## Reality Engine V3 — independent production pipeline

The default UI Quality mode now enters `core/reality-engine.js` directly. It resolves catalog selections, capture type, identity, pose, clothing, hand budget, occupancy, lighting and camera geometry into a structured `scene_state`, compiles that state once, and returns repair/validation diagnostics. It does not construct a legacy 23-section prompt first. The compatibility `full` and `ultra-short` formats remain available; callers can explicitly request `quality` or `reality`. The bedroom source constants now agree with the current reference geometry (left-wall AC, rear chair, horizontal-channel headboard, non-fixed footwear and spotlight counts). V3 remains a local deterministic planning engine, not a full scene renderer or image-analysis model. It cannot guarantee all free-text semantic conflicts or generated-image fidelity.
