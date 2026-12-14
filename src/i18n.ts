export type Lang = 'ar' | 'en';
const S = {
  app:['مِرسَم','Mirsam'], file:['ملف','File'], edit:['تحرير','Edit'], layer:['طبقة','Layer'], view:['عرض','View'],
  new:['مشروع جديد','New project'], openImg:['فتح صورة','Open image'], openProj:['فتح مشروع','Open project'], save:['حفظ المشروع','Save project'],
  expPng:['تصدير PNG','Export PNG'], expJpg:['تصدير JPG','Export JPG'], expWebp:['تصدير WebP','Export WebP'],
  undo:['تراجع','Undo'], redo:['إعادة','Redo'], addFill:['طبقة لون جديدة','New color layer'], addImg:['طبقة من صورة','Layer from image'],
  dup:['نسخ الطبقة','Duplicate'], del:['حذف','Delete'], group:['تجميع','Group'], ungroup:['فك المجموعة','Ungroup'], up:['رفع','Move up'], down:['خفض','Move down'],
  fit:['ملاءمة الشاشة','Fit to screen'], actual:['الحجم الفعلي 100%','Actual size 100%'], zin:['تكبير','Zoom in'], zout:['تصغير','Zoom out'],
  grid:['الشبكة','Grid'], rulers:['المساطر','Rulers'], theme:['الوضع الداكن أو الفاتح','Dark or light'], langBtn:['English','العربية'],
  move:['أداة التحريك','Move tool'], hand:['أداة اليد','Hand tool'], zoom:['أداة التكبير (مع Alt للتصغير)','Zoom tool (Alt to zoom out)'],
  props:['الخصائص','Properties'], history:['السجل','History'], layers:['الطبقات','Layers'], panels:['اللوحات','Panels'],
  docProps:['المستند','Document'], name:['الاسم','Name'], width:['العرض','Width'], height:['الارتفاع','Height'], bg:['لون الخلفية','Background'], transparent:['خلفية شفافة','Transparent'],
  gridSize:['خانة الشبكة (بكسل)','Grid cell (px)'], opacity:['الشفافية','Opacity'], blend:['وضع الدمج','Blend mode'], color:['اللون','Color'], rot:['الدوران','Rotation'],
  flipH:['قلب أفقي','Flip horizontal'], flipV:['قلب رأسي','Flip vertical'], mask:['القناع','Mask'], addMask:['إضافة قناع','Add mask'], delMask:['حذف القناع','Remove mask'],
  maskOn:['القناع مفعّل','Mask enabled'], shape:['الشكل','Shape'], rect:['مستطيل','Rectangle'], ellipse:['بيضاوي','Ellipse'], linear:['تدرج خطي','Linear gradient'],
  inset:['الهامش','Inset'], feather:['التنعيم','Feather'], angle:['الزاوية','Angle'], invert:['عكس القناع','Invert'],
  show:['إظهار أو إخفاء','Show or hide'], lock:['قفل','Lock'], toggleGroup:['فتح أو طي المجموعة','Expand or collapse'],
  empty:['لا توجد طبقات. أضف طبقة لون أو صورة.','No layers. Add a color layer or an image.'],
  multi:['طبقات محددة','layers selected'], create:['إنشاء','Create'], cancel:['إلغاء','Cancel'], custom:['مقاس مخصص','Custom size'], social:['سوشيال ميديا','Social media'], print:['طباعة (300dpi)','Print (300dpi)'],
  pPost:['منشور مربع','Square post'], pStory:['ستوري','Story'], pThumb:['صورة مصغرة','Thumbnail'], pCover:['غلاف فيسبوك','Facebook cover'], pHeader:['غلاف X','X header'], pCard:['بطاقة أعمال','Business card'],
  untitled:['بدون عنوان','Untitled'], group1:['مجموعة','Group'], color1:['لون','Color'], copy:['نسخة','copy'],
  badImg:['تعذر فتح الملف. اختر صورة PNG أو JPG أو WebP.','Could not open the file. Choose a PNG, JPG or WebP image.'],
  badProj:['هذا ليس ملف مشروع مِرسَم صالحاً.','This is not a valid Mirsam project file.'],
  replace:['لديك تغييرات غير محفوظة. هل تريد المتابعة وفقدانها؟','You have unsaved changes. Continue and lose them?'], go:['متابعة','Continue'],
  saved:['تم تنزيل ملف المشروع','Project file downloaded'], exported:['تم تنزيل الصورة','Image downloaded'],
  start:['البداية','Start'], hAdd:['إضافة طبقة','Add layer'], hDel:['حذف','Delete'], hMove:['تحريك','Move'], hChange:['تعديل','Change'], hOrder:['ترتيب','Reorder'], hGroup:['تجميع','Group'], hDoc:['إعدادات المستند','Document settings'], hMask:['قناع','Mask'],
} as const;
export type Key = keyof typeof S;
export const tr = (lang: Lang) => (k: Key): string => S[k][lang === 'ar' ? 0 : 1];
export const BLEND_AR = ['عادي','ضرب','شاشة','تراكب','تعتيم','تفتيح','تفتيح ملوّن','تغميق ملوّن','إضاءة قوية','إضاءة ناعمة','الفرق','الاستبعاد','تدرج اللون','التشبع','اللون','الإضاءة'];
