// ============================================================================
// SCHATETSU — 9-Language International Exam Standard Curriculum Bank
// Supports: ja (JLPT), ko (TOPIK), zh (HSK), en (CEFR/TOEIC), id (BIPA/UKBI),
//           de (Goethe), nl (CNaVT/NT2), ar (APT/CEFR), fr (DELF/DALF)
// Levels: 1=Beginner, 2=Intermediate, 3=Hard, 4=Ultra, 5=Native Level
// ============================================================================

export type StudyLanguage = 'ja' | 'en' | 'id' | 'ko' | 'de' | 'nl' | 'ar' | 'fr' | 'zh';
type DifficultyTierLevel = 1 | 2 | 3 | 4 | 5;

interface LocalizedSkillCopy {
  physical: string;
  defense: string;
  special: string;
  ultimate: string;
  move_advance: { label: string; desc: string };
  move_retreat: { label: string; desc: string };
  move_focus: { label: string; desc: string };
}

const LOCALIZED_SKILL_LABELS: Record<StudyLanguage, LocalizedSkillCopy> = {
  ja: {
    physical: 'Latih Kana',
    defense: 'Tangkis Kata',
    special: 'Uji Kanji',
    ultimate: 'Tes JLPT',
    move_advance: { label: 'Maju (前)', desc: '+25% Melee' },
    move_retreat: { label: 'Mundur (後)', desc: 'Guard +60 HP' },
    move_focus: { label: 'Fokus (集)', desc: '+35% Next' },
  },
  ko: {
    physical: 'Hangul Dasar',
    defense: 'Tangkis Kata',
    special: 'Pola TOPIK',
    ultimate: 'Tes TOPIK',
    move_advance: { label: 'Maju (앞)', desc: '+25% Melee' },
    move_retreat: { label: 'Mundur (뒤)', desc: 'Guard +60 HP' },
    move_focus: { label: 'Fokus (집)', desc: '+35% Next' },
  },
  zh: {
    physical: 'Pinyin Dasar',
    defense: 'Tangkis Nada',
    special: 'Uji Hanzi',
    ultimate: 'Tes HSK',
    move_advance: { label: 'Maju (进)', desc: '+25% Melee' },
    move_retreat: { label: 'Mundur (退)', desc: 'Guard +60 HP' },
    move_focus: { label: 'Fokus (专)', desc: '+35% Next' },
  },
  en: {
    physical: 'Vocab Hit',
    defense: 'Parry Guard',
    special: 'Grammar Uji',
    ultimate: 'TOEIC Test',
    move_advance: { label: 'Advance', desc: '+25% Melee' },
    move_retreat: { label: 'Retreat', desc: 'Guard +60 HP' },
    move_focus: { label: 'Focus', desc: '+35% Next' },
  },
  id: {
    physical: 'Kosakata',
    defense: 'Tangkis Baku',
    special: 'Tata Bahasa',
    ultimate: 'Uji BIPA',
    move_advance: { label: 'Maju', desc: '+25% Melee' },
    move_retreat: { label: 'Mundur', desc: 'Guard +60 HP' },
    move_focus: { label: 'Fokus', desc: '+35% Next' },
  },
  de: {
    physical: 'Wort-Schlag',
    defense: 'Abwehr',
    special: 'Kasus-Test',
    ultimate: 'Goethe Test',
    move_advance: { label: 'Vorwärts', desc: '+25% Melee' },
    move_retreat: { label: 'Zurück', desc: 'Guard +60 HP' },
    move_focus: { label: 'Fokus', desc: '+35% Next' },
  },
  nl: {
    physical: 'Woord-Slag',
    defense: 'Verweer',
    special: 'Grammatica',
    ultimate: 'NT2 Toets',
    move_advance: { label: 'Vooruit', desc: '+25% Melee' },
    move_retreat: { label: 'Terug', desc: 'Guard +60 HP' },
    move_focus: { label: 'Focus', desc: '+35% Next' },
  },
  ar: {
    physical: 'Mufradat',
    defense: 'Difa’ Dasar',
    special: 'Uji Nahwu',
    ultimate: 'Tes APT',
    move_advance: { label: 'Taqaddum', desc: '+25% Melee' },
    move_retreat: { label: 'Taraju’', desc: 'Guard +60 HP' },
    move_focus: { label: 'Tarkiz', desc: '+35% Next' },
  },
  fr: {
    physical: 'Lexique Hit',
    defense: 'Défense',
    special: 'Grammaire',
    ultimate: 'Test DELF',
    move_advance: { label: 'Avancer', desc: '+25% Melee' },
    move_retreat: { label: 'Reculer', desc: 'Guard +60 HP' },
    move_focus: { label: 'Focus', desc: '+35% Next' },
  },
};

export function getLocalizedSkillCopy(studyLang: StudyLanguage): LocalizedSkillCopy {
  return LOCALIZED_SKILL_LABELS[studyLang] || LOCALIZED_SKILL_LABELS.ja;
}

interface StudyLanguageMeta {
  code: StudyLanguage;
  native: string;
  nameId: string;
  nameEn: string;
  examStandard: string;
  speechLang: string;
  sampleChar: string;
  accent: string;
}

interface MultiLangExamItem {
  id: string;
  prompt: string;
  reading: string;
  question: string;
  answer: string;
  distractors: [string, string, string];
  meaning_id: string;
  meaning_en: string;
  example: string;
  explanation: string;
  level: DifficultyTierLevel;
  section: 'script' | 'vocab' | 'grammar' | 'reading';
  examTag: string;
  speakText: string;
}

export const STUDY_LANGUAGES: ReadonlyArray<StudyLanguageMeta> = [
  { code: 'ja', native: '日本語', nameId: 'Bahasa Jepang', nameEn: 'Japanese', examStandard: 'JLPT N5–N1 • JFT-Basic', speechLang: 'ja-JP', sampleChar: 'あ', accent: '#FF5C77' },
  { code: 'ko', native: '한국어', nameId: 'Bahasa Korea', nameEn: 'Korean', examStandard: 'TOPIK I & II (Lv.1–6)', speechLang: 'ko-KR', sampleChar: '한', accent: '#5CA4FF' },
  { code: 'zh', native: '中文', nameId: 'Bahasa Mandarin', nameEn: 'Chinese', examStandard: 'HSK 1–6', speechLang: 'zh-CN', sampleChar: '汉', accent: '#FF8A4C' },
  { code: 'en', native: 'English', nameId: 'Bahasa Inggris', nameEn: 'English', examStandard: 'CEFR A1–C2 • TOEIC', speechLang: 'en-US', sampleChar: 'Aa', accent: '#38D9A9' },
  { code: 'id', native: 'Bahasa Indonesia', nameId: 'Bahasa Indonesia', nameEn: 'Indonesian', examStandard: 'BIPA 1–6 • UKBI', speechLang: 'id-ID', sampleChar: 'BI', accent: '#E11D48' },
  { code: 'de', native: 'Deutsch', nameId: 'Bahasa Jerman', nameEn: 'German', examStandard: 'Goethe-Zertifikat A1–C2', speechLang: 'de-DE', sampleChar: 'Ää', accent: '#F59E0B' },
  { code: 'nl', native: 'Nederlands', nameId: 'Bahasa Belanda', nameEn: 'Dutch', examStandard: 'CNaVT • NT2 A1–C2', speechLang: 'nl-NL', sampleChar: 'IJ', accent: '#FB923C' },
  { code: 'ar', native: 'العربية', nameId: 'Bahasa Arab', nameEn: 'Arabic', examStandard: 'APT • CEFR A1–C2', speechLang: 'ar-SA', sampleChar: 'ع', accent: '#10B981' },
  { code: 'fr', native: 'Français', nameId: 'Bahasa Prancis', nameEn: 'French', examStandard: 'DELF / DALF A1–C2', speechLang: 'fr-FR', sampleChar: 'Éé', accent: '#8E6CEF' },
];

export function normalizeStudyLanguage(raw?: string | null): StudyLanguage {
  const valid: StudyLanguage[] = ['ja', 'en', 'id', 'ko', 'de', 'nl', 'ar', 'fr', 'zh'];
  return valid.includes(raw as StudyLanguage) ? (raw as StudyLanguage) : 'ja';
}

export function getStudyLanguageMeta(code: StudyLanguage): StudyLanguageMeta {
  return STUDY_LANGUAGES.find(l => l.code === code) || STUDY_LANGUAGES[0];
}

// Tuple: [prompt, reading, question, answer, d1, d2, d3, meaning_id, meaning_en, example, explanation, level, section, examTag]
type RawRow = [
  string, string, string, string, string, string, string,
  string, string, string, string, DifficultyTierLevel, 'script' | 'vocab' | 'grammar' | 'reading', string,
];

function hydrate(prefix: string, rows: RawRow[]): MultiLangExamItem[] {
  return rows.map((r, i) => ({
    id: `${prefix}_${i + 1}`,
    prompt: r[0],
    reading: r[1],
    question: r[2],
    answer: r[3],
    distractors: [r[4], r[5], r[6]],
    meaning_id: r[7],
    meaning_en: r[8],
    example: r[9],
    explanation: r[10],
    level: r[11],
    section: r[12],
    examTag: r[13],
    speakText: r[0].replace(/\[.*?\]|\(\s*＿＿\s*\)|＿+/g, r[3]).trim(),
  }));
}

const KO_ROWS: RawRow[] = [
  ['안녕하세요', 'annyeonghaseyo', 'Pilih arti salam formal standar Korea:', 'Halo / Apa kabar (sopan)', 'Selamat tidur', 'Terima kasih', 'Sampai jumpa', 'halo (sopan)', 'hello (polite)', '안녕하세요, 저는 민수입니다.', '요 (yo) dipakai untuk salam sopan sehari-hari.', 1, 'vocab', 'TOPIK I Lv.1'],
  ['감사합니다', 'gamsahamnida', 'Arti ungkapan formal berakhiran -ㅂ니다 ini?', 'Terima kasih banyak', 'Mohon maaf', 'Permisi', 'Tidak masalah', 'terima kasih (formal)', 'thank you (formal)', '도와주셔서 감사합니다.', '-ㅂ니다/-습니다 adalah akhiran sangat formal (격식체).', 1, 'vocab', 'TOPIK I Lv.1'],
  ['학교에 ( ＿＿ )', 'hakgyo-e ...', 'Pilih kata kerja pergi yang tepat dalam bentuk -아/어요:', '가요', '와요', '자요', '먹어요', 'pergi ke sekolah', 'go to school', '매일 아침 학교에 가요.', '가다 + 아요 berubah menjadi 가요.', 1, 'grammar', 'TOPIK I Lv.1'],
  ['이것은 책( ＿＿ )', 'igeoseun chaek...', 'Pilih kopula formal "adalah buku" (akhiran konsonan):', '입니다', '입니까', '예요', '이에요가', 'ini adalah buku', 'this is a book', '이것은 한국어 책입니다.', 'Kata benda + 입니다 menyatakan kalimat berita formal.', 1, 'grammar', 'TOPIK I Lv.1'],
  ['저는 학생( ＿＿ ) 한국어를 배워요', 'jeoneun haksaeng...', 'Partikel subjek / penanda topik setelah vokal vs konsonan (학생 = akhiran ㄱ):', '이고 / 이라서', '은', '가', '를', 'saya mahasiswa', 'I am a student', '저는 학생이에요.', '이/가 atau 은/는? Gunakan 은/는 pada topik, pada frasa "adalah... dan" memakai -이고.', 1, 'grammar', 'TOPIK I Lv.1'],
  ['사과를 ( ＿＿ )', 'sagwa-reul ...', 'Pilih kata kerja makan bentuk sopan:', '먹어요', '마셔요', '읽어요', '입어요', 'makan apel', 'eat an apple', '아침마다 사과를 먹어요.', '먹다 bervokal 어, maka + 어요 = 먹어요.', 1, 'vocab', 'TOPIK I Lv.1'],
  ['도서관( ＿＿ ) 공부해요', 'doseogwan... gongbuhaeyo', 'Partikel tempat dilakukannya suatu aksi aktif:', '에서', '에', '으로', '부터', 'belajar di perpustakaan', 'study at the library', '주말에는 도서관에서 공부해요.', '에서 menandai lokasi berlangsungnya aktivitas.', 1, 'grammar', 'TOPIK I Lv.1'],
  ['ㄱ + ㅏ', 'g + a', 'Hasil gabungan huruf konsonan ㄱ dan vokal ㅏ dalam Hangul:', '가', '나', '다', '카', 'suku kata ga', 'syllable ga', '가방 (tas)', 'ㄱ = g/k, ㅏ = a -> 가 (ga).', 1, 'script', 'TOPIK Hangul'],
  ['ㅎ + ㅏ + ㄴ', 'h + a + n', 'Hasil gabungan huruf konsonan ㅎ, vokal ㅏ, dan batchim ㄴ:', '한', '간', '난', '산', 'suku kata han', 'syllable han', '한국어 (Bahasa Korea)', 'ㅎ (h) + ㅏ (a) + ㄴ (n) = 한 (han).', 1, 'script', 'TOPIK Hangul'],
  ['지하철', 'jihacheol', 'Apa arti kata transportasi perkotaan ini?', 'Kereta bawah tanah', 'Bus kota', 'Pesawat terbang', 'Kapal feri', 'kereta bawah tanah', 'subway', '지하철을 타고 회사에 가요.', '지하 (bawah tanah) + 철 (besi/rel).', 1, 'vocab', 'TOPIK I Lv.2'],
  ['시간이 없어서 택시를 ( ＿＿ )', 'sigani eopseoseo taeksireul...', 'Lengkapi kalimat masa lampau "-아/었어용":', '탔어요', '타요', '탈 거예요', '타고 있어요', 'naik taksi karena tidak ada waktu', 'took a taxi due to no time', '늦어서 택시를 탔어요.', '-아/어서 (sebab) berpasangan dengan bentuk lampau 탔어요.', 2, 'grammar', 'TOPIK I Lv.2'],
  ['주말에 영화를 ( ＿＿ ) 친구를 만났어요', 'jumare yeonghwareul...', 'Pilih penghubung "menonton film lalu bertemu teman" (urutan aksi):', '보고', '보러', '보지만', '보거나', 'menonton lalu bertemu', 'watched and then met', '영화를 보고 저녁을 먹었어요.', '-고 menghubungkan dua tindakan berurutan.', 2, 'grammar', 'TOPIK I Lv.2'],
  ['내일 비가 올 것 ( ＿＿ )', 'naeil biga ol geot...', 'Ekspresi dugaan masa depan ("Sepertinya besok turun hujan"):', '같아요', '있어요', '해요', '돼요', 'sepertinya akan hujan', 'looks like it will rain', '구름이 많아서 비가 올 것 같아요.', '-(으)ㄹ 것 같다 menyatakan perkiraan/dugaan.', 2, 'grammar', 'TOPIK II Lv.3'],
  ['회의에 ( ＿＿ ) 서류를 미리 준비했습니다', 'hoeuie ... seoryureul...', 'Pilih penghubung maksud/tujuan "untuk menghadiri rapat":', '참석하려고', '참석해서', '참석해도', '참석하든지', 'berniat menghadiri rapat', 'in order to attend the meeting', '출국하려고 비자를 신청했어요.', '-(으)려고 menyatakan maksud/tujuan pelaku.', 2, 'grammar', 'TOPIK II Lv.3'],
  ['약속 시간을 ( ＿＿ ) 못해서 죄송합니다', 'yaksok siganeul...', 'Kolokasi TOPIK untuk "menepati janji / waktu":', '지키지', '버리지', '잃지', '풀지', 'menepati waktu janji', 'keep an appointment', '시간 약속을 꼭 지켜 주세요.', '시간을 지키다 = menepati waktu.', 2, 'vocab', 'TOPIK II Lv.3'],
  ['한국 생활에 ( ＿＿ ) 어려웠지만 지금은 괜찮아요', 'hanguk saenghware...', 'Pilih kosakata "beradaptasi":', '적응하기가', '포기하기가', '거절하기가', '연기하기가', 'beradaptasi dengan kehidupan Korea', 'adapting to life in Korea', '새로운 환경에 빨리 적응했어요.', '적응하다 = beradaptasi.', 2, 'vocab', 'TOPIK II Lv.4'],
  ['비가 오는데( ＿＿ ) 등산을 갔어요', 'biga oneunde...', 'Akhiran kontras "Meskipun hujan tetap pergi mendaki":', '도', '서', '면', '까', 'meskipun hujan tetap...', 'even though it rained...', '바쁜데도 도와주셔서 감사해요.', '-는데도 menyatakan pertentangan kuat (meskipun).', 3, 'grammar', 'TOPIK II Lv.4'],
  ['경제가 ( ＿＿ ) 일자리가 늘어나고 있습니다', 'gyeongjega...', 'Hubungan proporsional "Seiring ekonomi membaik, lapangan kerja bertambah":', '발전함에 따라', '발전할 뿐 아니라', '발전하는 바람에', '발전할 뻔해서', 'seiring berkembangnya ekonomi', 'as the economy develops', '기술이 발달함에 따라 생활이 편해졌어요.', '-(으)ㅁ에 따라 = seiring dengan / sesuai perubahan.', 3, 'grammar', 'TOPIK II Lv.5'],
  ['선생님께서 학생들에게 말씀을 ( ＿＿ )', 'seonsaengnimkkeseo...', 'Bentuk honorifik (높임말) dari kata kerja "berkata / berbicara":', '하셨습니다', '물었습니다', '들었습니다', '주셨습니다', 'guru menyampaikan perkataan', 'the teacher spoke (honorific)', '할아버지께서 진지를 드셨어요.', '-시- + 었 = -셨습니다 untuk menghormati subjek (-께서).', 2, 'grammar', 'TOPIK I Lv.2'],
  ['모르는 단어가 나오면 사전을 ( ＿＿ )', 'moreuneun daneoga naomyeon...', 'Kolokasi TOPIK: "mencari arti kata di kamus":', '찾아보세요', '읽어 보세요', '만들어 보세요', '고쳐 보세요', 'carilah di kamus', 'look it up in a dictionary', '이해가 안 되면 사전을 찾아보세요.', '사전을 찾다 = mencari kata di kamus.', 2, 'reading', 'TOPIK I Lv.2'],
  ['오늘 날씨가 어제보다 훨씬 ( ＿＿ )', 'oneul nalssiga eojeboda...', 'Perbandingan TOPIK: kata sifat tidak beraturan 추워요 berasal dari dasar:', '춥다', '덥다', '맑다', '따뜻하다', 'cuaca hari ini jauh lebih dingin', 'today is much colder than yesterday', '겨울이라서 날씨가 아주 추워요.', 'ㅂ-불규칙: 춥다 + 어요 = 추워요.', 1, 'grammar', 'TOPIK I Lv.1'],
  ['대중교통을 이용하면 환경 보호에 ( ＿＿ ) 됩니다', 'daejung-gyotongeul...', 'Kosakata bacaan TOPIK II "membantu / berkontribusi pada perlindungan lingkungan":', '도움이', '문제가', '위험이', '실수가', 'bermanfaat bagi lingkungan', 'helpful for environmental protection', '작은 실천이 큰 도움이 됩니다.', '도움이 되다 = menjadi bantuan / bermanfaat.', 3, 'reading', 'TOPIK II Lv.4'],
  ['설문 조사 결과를 바탕으로 보고서를 작성했습니다', 'seolmun josa gyeolgwareul...', 'Makna frasa formal 「~을/를 바탕으로」 dalam laporan TOPIK II:', 'Berdasarkan hasil survei', 'Terlepas dari hasil survei', 'Akibat kegagalan survei', 'Sebelum hasil survei keluar', 'berdasarkan hasil survei', 'based on the survey results', '경험을 바탕으로 새 계획을 세웠어요.', '~을/를 바탕으로 = berlandaskan / berdasarkan.', 4, 'reading', 'TOPIK II Lv.5'],
  ['백문이 불여일견', 'baengmuni buryeoilgyeon', 'Makna peribahasa Sino-Korea (사자성어) yang sering muncul di TOPIK II:', 'Melihat sekali lebih baik daripada mendengar seratus kali', 'Seribu langkah dimulai dari satu niat', 'Usaha keras tidak akan mengkhianati hasil', 'Batu pun berlubang oleh tetesan air', 'melihat langsung lebih jelas daripada sekadar mendengar', 'seeing once is better than hearing 100 times', '백문이 불여일견이라고 직접 가 봅시다.', '百聞不如一見 (TOPIK II Lv.5–6).', 5, 'vocab', 'TOPIK II Lv.6'],
  ['아무리 바쁘더라도 식사는 거르지 마세요', 'amuri bappeudeorado...', 'Pola konsesif tingkat lanjut "-(으)더라도" berarti:', 'Sekalipun sangat sibuk, jangan melewatkan makan', 'Karena sibuk, langsung makan saja', 'Setiap kali sibuk, selalu lupa jalan pulang', 'Sebelum sibuk, selesaikan semua tugas', 'sekalipun sibuk tetap jaga makan', 'no matter how busy, do not skip meals', '아무리 어렵더라도 끝까지 해 보겠습니다.', '-(으)더라도 menandai pengandaian ekstrem ("sekalipun...").', 4, 'grammar', 'TOPIK II Lv.5'],
  ['일석이조', 'ilseogijo', 'Arti idiom asli 4 aksara "satu batu dua burung" (一石二鳥):', 'Sekali mendayung dua tiga pulau terlampaui', 'Menunda pekerjaan sampai terlambat', 'Berubah pikiran di menit akhir', 'Bekerja tanpa hasil yang pasti', 'sekali kerja dua manfaat', 'kill two birds with one stone', '산책도 하고 장도 보니 일석이조네요.', 'Sangat umum dipakai penutur asli Korea dalam berita & percakapan.', 5, 'vocab', 'TOPIK Native'],
  ['그 사람의 말에는 앞뒤가 맞지 않아서 납득하기 어렵다', 'apdwiga matji anta', 'Apa makna ungkapan idiomatis penutur asli 「앞뒤가 맞지 않다」?', 'Tidak logis / saling bertentangan antara awal dan akhir', 'Terlalu sopan saat berbicara di depan umum', 'Bicara terlalu cepat sampai sulit dicatat', 'Sangat ramah kepada orang baru', 'ucapannya tidak konsisten / tidak masuk akal', 'inconsistent / contradicts itself', '증언의 앞뒤가 맞지 않아 재조사가 필요합니다.', '앞뒤 (depan-belakang) = alur logika argumen.', 5, 'reading', 'TOPIK Native'],
];

const ZH_ROWS: RawRow[] = [
  ['你好', 'nǐ hǎo', 'Arti sapaan dasar Bahasa Mandarin ini?', 'Halo / Hai', 'Selamat tinggal', 'Maaf', 'Terima kasih', 'halo', 'hello', '你好，很高兴认识你！', 'Sapaan standar paling dasar di HSK 1.', 1, 'vocab', 'HSK 1'],
  ['谢谢', 'xiè xie', 'Arti kata sopan ini dalam Mandarin:', 'Terima kasih', 'Permisi', 'Tidak apa-apa', 'Silakan duduk', 'terima kasih', 'thank you', '谢谢你的帮助！', 'Suku kata kedua dibaca nada netral.', 1, 'vocab', 'HSK 1'],
  ['我是( ＿＿ )', 'wǒ shì ...', 'Pilih kata untuk "mahasiswa / pelajar":', '学生', '老师', '医生', '朋友', 'saya adalah pelajar', 'I am a student', '我是印尼学生。', '是 (shì) menghubungkan subjek dan kata benda.', 1, 'vocab', 'HSK 1'],
  ['一( ＿＿ )书', 'yī ... shū', 'Pilih kata satuan (量词 / measure word) HSK 1 untuk buku:', '本', '个', '杯', '只', 'sebuah buku', 'a book', '桌子上有一本书。', '本 (běn) dipakai untuk benda berjilid seperti buku/majalah.', 1, 'grammar', 'HSK 1'],
  ['我喜欢( ＿＿ )茶', 'wǒ xǐhuan ... chá', 'Pilih kata kerja yang tepat untuk teh:', '喝', '吃', '看', '买', 'suka minum teh', 'like drinking tea', '爸爸每天早上喝茶。', '喝 (hē) = minum; 吃 (chī) = makan.', 1, 'vocab', 'HSK 1'],
  ['氵 (三点水)', 'sān diǎn shuǐ', 'Radikal tiga titik air di sebelah kiri Hanzi (contoh 河, 洗, 海) menandakan makna terkait:', 'Air / cairan', 'Api / panas', 'Kayu / pohon', 'Ucapan / kata', 'unsur air', 'water element', '江、河、湖、海都有三点水。', 'Radikal 氵 berasal dari 水 (air).', 1, 'script', 'HSK 1'],
  ['訁 / 讠 (言字旁)', 'yán zì páng', 'Radikal bicara pada Hanzi 说, 话, 语, 词 berhubungan dengan:', 'Bahasa & bicara', 'Logam & uang', 'Berjalan & kaki', 'Hati & emosi', 'unsur kata/bicara', 'speech & language', '说话、语言、认识都用言字旁。', '讠 berasal dari 言 (ucapan/bahasa).', 1, 'script', 'HSK 2'],
  ['昨天我( ＿＿ )电影了', 'zuótiān wǒ ... diànyǐng le', 'Pilih kata kerja "menonton" + partikel aspek 了:', '看', '听', '写', '住', 'kemarin saya menonton film', 'I watched a movie yesterday', '昨晚我看了一部中国电影。', '看电影 = menonton film; 了 menandai aksi selesai.', 1, 'grammar', 'HSK 1'],
  ['你的汉语说( ＿＿ )很好！', 'nǐ de Hànyǔ shuō ... hěn hǎo', 'Partikel komplemen derajat setelah kata kerja 说 (berbicara dengan sangat baik):', '得', '的', '地', '着', 'berbahasa Mandarin dengan sangat baik', 'speak Chinese very well', '他跑得非常快。', 'Kata kerja + 得 + kata sifat menjelaskan tingkat/cara aksi.', 2, 'grammar', 'HSK 2'],
  ['虽然下雨，( ＿＿ )我们还是去上班', 'suīrán xiàyǔ, ... wǒmen...', 'Pasangan konjungsi HSK 2 dari 虽然 (walaupun):', '但是', '因为', '所以', '而且', 'meskipun hujan, namun tetap kerja', 'although it rains, we still go to work', '虽然工作很忙，但是我很开心。', '虽然... 但是... = meskipun... tetapi...', 2, 'grammar', 'HSK 2'],
  ['我去( ＿＿ )北京，觉得那里很美', 'wǒ qù ... Běijīng', 'Partikel pengalaman HSK 2 ("pernah pergi ke Beijing"):', '过', '着', '在', '了', 'pernah pergi ke Beijing', 'have been to Beijing', '我吃过北京烤鸭。', 'Kata kerja + 过 menyatakan pengalaman masa lalu.', 2, 'grammar', 'HSK 2'],
  ['请( ＿＿ )书放在桌子上', 'qǐng ... shū fàng zài zhuōzi shàng', 'Konstruksi HSK 3 untuk memindahkan objek ("tolong taruh buku di atas meja"):', '把', '被', '比', '给', 'menaruh buku di meja', 'put the book on the table', '我把作业写完了。', 'S + 把 + Objek + Kata Kerja + hasil.', 2, 'grammar', 'HSK 3'],
  ['我的手机( ＿＿ )弟弟拿走了', 'wǒ de shǒujī ... dìdi názǒu le', 'Kalimat pasif HSK 3 ("HP saya dibawa pergi oleh adik"):', '被', '把', '让', '使', 'diambil oleh adik', 'was taken by younger brother', '杯子被小猫打破了。', 'Subjek (korban) + 被 + Pelaku + Kata Kerja.', 2, 'grammar', 'HSK 3'],
  ['不仅... ( ＿＿ )...', 'bùjǐn ...', 'Pasangan konjungsi HSK 4 "bukan hanya..., melainkan juga...":', '而且', '但是', '否则', '即使', 'tidak hanya... tetapi juga...', 'not only... but also...', '他不仅会说汉语，而且写得很好。', '不仅... 而且... = tidak hanya..., bahkan juga...', 2, 'grammar', 'HSK 4'],
  ['准时', 'zhǔn shí', 'Arti kosakata bisnis/kerja HSK 3 ini:', 'Tepat waktu', 'Lembur', 'Cuti sakit', 'Terlambat', 'tepat waktu', 'punctual / on time', '面试一定要准时到。', '准 (tepat) + 时 (waktu).', 2, 'vocab', 'HSK 3'],
  ['保护环境', 'bǎo hù huán jìng', 'Arti frasa standar bacaan HSK 4:', 'Melindungi lingkungan', 'Meningkatkan gaji', 'Menghindari kemacetan', 'Menghemat waktu', 'melindungi lingkungan', 'protect the environment', '我们每个人都应该保护环境。', 'Sering muncul dalam teks esai HSK 4.', 2, 'reading', 'HSK 4'],
  ['不管有多难，我( ＿＿ )要坚持下去', 'bùguǎn yǒu duō nán, wǒ ... yào...', 'Kata bantu HSK 4 pasangan 不管 ("tidak peduli sesulit apa pun, tetap..."):', '都', '才', '就', '再', 'bagaimanapun sulitnya tetap berusaha', 'no matter how hard, still persist', '不管天气怎么样，他都去跑步。', '不管... 都... = tidak peduli..., semuanya/tetap...', 3, 'grammar', 'HSK 4'],
  ['随着科技的发展', 'suízhe kējì de fāzhǎn', 'Makna frasa pembuka bacaan HSK 5:', 'Seiring berkembangnya teknologi', 'Sebelum teknologi ditemukan', 'Walaupun teknologi mahal', 'Sebagai ganti teknologi', 'seiring perkembangan teknologi', 'along with the development of tech', '随着经济的发展，生活水平提高了。', '随着 + X + 的发展 = seiring perkembangan X.', 3, 'reading', 'HSK 5'],
  ['半途而废', 'bàn tú ér fèi', 'Makna idiom Chengyu (成语) HSK 5 ini:', 'Berhenti di tengah jalan (menyerah)', 'Bekerja dari pagi sampai malam', 'Mencapai sukses besar', 'Saling membantu sesama', 'menyerah setengah jalan', 'give up halfway', '学语言不能半途而废，要每天坚持。', '半途 (setengah jalan) + 废 (batal/berhenti).', 3, 'vocab', 'HSK 5'],
  ['哪怕失败了，也不应该灰心', 'nǎpà shībài le, yě bù yīnggāi huīxīn', 'Makna utama kalimat HSK 5–6 ini:', 'Meskipun gagal, tidak boleh berkecil hati', 'Jika gagal, hentikan semua proyek', 'Kegagalan pasti membuktikan kelemahan', 'Jangan mencoba hal yang berisiko', 'meski gagal jangan putus asa', 'even if you fail, do not lose heart', '哪怕只有一线希望，我们也要努力。', '哪怕... 也... = sekalipun/meskipun..., tetap...', 4, 'reading', 'HSK 5'],
  ['图书馆', 'tú shū guǎn', 'Tempat apakah yang dimaksud kata HSK 2 ini?', 'Perpustakaan', 'Rumah sakit', 'Stasiun kereta', 'Kantor pos', 'perpustakaan', 'library', '周末我在图书馆看书。', '馆 (guǎn) sering untuk gedung fasilitas publik.', 1, 'vocab', 'HSK 2'],
  ['既然你决定了，那( ＿＿ )这样做吧', 'jìrán nǐ juédìng le, nà ...', 'Pasangan konjungsi HSK 4 dari 既然 ("karena sudah..., maka..."):', '就', '才', '却', '倒', 'karena sudah memutuskan, lakukan saja', 'since you decided, go ahead', '既然下雨了，咱们就坐地铁去吧。', '既然... 就... = karena kenyataannya..., maka...', 3, 'grammar', 'HSK 4'],
  ['效率', 'xiào lǜ', 'Kosakata HSK 5 dunia kerja (提高工作效率):', 'Efisiensi', 'Pengeluaran', 'Kerusakan', 'Keuntungan', 'efisiensi', 'efficiency', '用新方法可以大大提高工作效率。', '提高效率 = meningkatkan efisiensi.', 4, 'vocab', 'HSK 5'],
  ['画蛇添足', 'huà shé tiān zú', 'Arti Chengyu HSK 6 "melukis ular lalu menambah kaki":', 'Menambah hal yang justru merusak/sia-sia', 'Berjalan secepat kilat', 'Melukis dengan sangat teliti', 'Menyelesaikan tugas sebelum waktu', 'melakukan tambahan tak perlu', 'ruin something by overdoing it', '文章已经很好了，再改下去就是画蛇添足。', 'Tambahan berlebihan malah mengacaukan hasil.', 5, 'vocab', 'HSK 6'],
  ['未雨绸缪', 'wèi yǔ chóu móu', 'Makna Chengyu tingkat penutur asli HSK 6 ini:', 'Bersiap siaga sebelum masalah terjadi', 'Menunggu hujan reda baru bekerja', 'Menyesali keputusan yang lalu', 'Memilih jalan pintas berbahaya', 'sedia payung sebelum hujan', 'prepare ahead before trouble comes', '面对市场变化，企业必须未雨绸缪。', 'Sedia payung sebelum hujan (persiapan matang dini).', 5, 'vocab', 'HSK Native'],
  ['与其坐等机会，( ＿＿ )主动创造条件', 'yǔqí zuòděng jīhuì...', 'Konstruksi retorika tingkat tinggi HSK 6 "Daripada ..., lebih baik ...":', '不如', '不如说', '否则', '既然', 'daripada menunggu peluang, lebih baik menciptakannya', 'rather than waiting, create opportunities', '与其抱怨环境，不如先改变自己。', '与其 A，不如 B = daripada A, lebih bijak B.', 4, 'grammar', 'HSK 6'],
];

const EN_ROWS: RawRow[] = [
  ['Good morning, how are you?', 'greet', 'Natural polite response in CEFR A1 conversation:', 'I am doing well, thank you!', 'Yes, yesterday morning.', 'No, I am a teacher.', 'At eight o clock please.', 'Saya baik, terima kasih', 'I am doing well, thank you!', 'A: Good morning! B: I am doing well, thank you!', 'Respon sopan standar untuk pertanyaan kabar.', 1, 'vocab', 'CEFR A1'],
  ['She ( ＿＿ ) to the office every weekday.', 'present simple', 'Choose the correct 3rd-person singular verb:', 'goes', 'go', 'going', 'gone', 'pergi (kebiasaan)', 'goes (habitual)', 'My colleague goes by train.', 'Subjek tunggal (She/He/It) + Verb-s/es pada Present Simple.', 1, 'grammar', 'CEFR A1'],
  ['There ( ＿＿ ) two laptops on the desk.', 'existential', 'Select the plural verb agreement:', 'are', 'is', 'was', 'has', 'ada dua laptop di meja', 'there are two laptops', 'There are three files left.', 'Subjek jamak (two laptops) memakai There are.', 1, 'grammar', 'CEFR A1'],
  ['Deadline', 'ˈdedlaɪn', 'Meaning in workplace English (CEFR A2 / TOEIC):', 'Batas waktu penyelesaian tugas', 'Istirahat makan siang', 'Ruang rapat utama', 'Bonus tahunan', 'batas waktu akhir', 'final time limit for a task', 'Please submit the report before the Friday deadline.', 'Istilah wajib TOEIC & dunia kerja.', 1, 'vocab', 'TOEIC A2'],
  ['We ( ＿＿ ) the contract yesterday afternoon.', 'past simple', 'Completed action at a definite past time:', 'signed', 'sign', 'signing', 'have sign', 'menandatangani kontrak kemarin', 'signed the contract yesterday', 'The manager signed all documents yesterday.', 'Penanda waktu lampau pasti ("yesterday") memakai Past Simple.', 1, 'grammar', 'CEFR A2'],
  ['Look at those dark clouds! It ( ＿＿ ) rain soon.', 'prediction', 'Prediction based on clear present evidence:', 'is going to', 'was', 'had', 'were to', 'akan segera hujan', 'is going to rain soon', 'Watch out, the box is going to fall!', 'Bukti visual di depan mata memakai be going to.', 2, 'grammar', 'CEFR B1'],
  ['If I ( ＿＿ ) more fluent, I would apply for that Tokyo role.', '2nd conditional', 'Hypothetical present condition (CEFR B1):', 'were', 'am', 'will be', 'have been', 'andaikan saya lebih fasih', 'if I were more fluent', 'If I were you, I would practice daily.', 'Second Conditional: If + Past/were, S + would + V1.', 2, 'grammar', 'CEFR B1'],
  ['Postpone', 'pəʊstˈpəʊn', 'Exact synonym phrasal verb in TOEIC:', 'Put off', 'Give up', 'Look up', 'Carry out', 'menunda', 'delay to a later time', 'They decided to put off the meeting until Monday.', 'postpone = put off (menunda jadwal).', 2, 'vocab', 'TOEIC B1'],
  ['Neither the director nor the engineers ( ＿＿ ) ready yet.', 'agreement', 'Verb agrees with the closer subject ("the engineers"):', 'are', 'is', 'was', 'has', 'belum siap', 'are not ready yet', 'Neither Maya nor her teammates are late.', 'Aturan neither... nor...: verba mengikuti subjek terdekat.', 2, 'grammar', 'TOEIC B2'],
  ['By next June, she ( ＿＿ ) at this firm for five years.', 'future perfect', 'Action completed before a future point:', 'will have worked', 'worked', 'is working', 'works', 'akan sudah bekerja 5 tahun', 'will have worked for 5 years', 'By 2030, I will have mastered three languages.', 'By + waktu depan memicu Future Perfect (will have + V3).', 2, 'grammar', 'CEFR B2'],
  ['Mandatory', 'ˈmændətɔːri', 'Best synonym in official exam notices:', 'Compulsory / Required', 'Optional / Free', 'Temporary / Brief', 'Hidden / Secret', 'wajib / harus', 'required by rule', 'Safety helmets are mandatory inside the factory.', 'mandatory = compulsory (wajib).', 2, 'vocab', 'TOEIC B1'],
  ['Hardly ( ＿＿ ) opened the email when the client called.', 'inversion', 'Negative adverb inversion at sentence start (CEFR C1):', 'had I', 'I had', 'did I', 'have I', 'baru saja membuka email', 'hardly had I opened', 'Never have I seen such precision!', 'Hardly/Scarcely + had + S + V3 + when...', 3, 'grammar', 'CEFR C1'],
  ['The proposal was rejected ( ＿＿ ) insufficient budget data.', 'preposition', 'Choose the preposition that takes a noun phrase:', 'due to', 'because', 'although', 'despite of', 'karena data anggaran kurang', 'due to insufficient data', 'The flight was delayed due to heavy fog.', 'due to + Noun Phrase; because + Clause.', 2, 'grammar', 'TOEIC B1'],
  ['Mitigate', 'ˈmɪtɪɡeɪt', 'Meaning in TOEFL/IELTS academic passages:', 'Mengurangi dampak buruk / meringankan', 'Mempercepat pertumbuhan', 'Menghapus secara total', 'Menggandakan risiko', 'meringankan / meminimalkan', 'make less severe or painful', 'Backup batteries mitigate the risk of data loss.', 'Kata akademis C1: mitigate risk = menekan dampak risiko.', 3, 'vocab', 'CEFR C1'],
  ['Not only ( ＿＿ ) the exam, but she also topped the rank.', 'inversion', 'Inversion after "Not only" (C1):', 'did she pass', 'she passed', 'passed she', 'she did pass', 'bukan hanya lulus ujian', 'did she pass the exam', 'Not only did he apologize, he fixed the bug.', 'Not only + aux + S + V.', 3, 'grammar', 'CEFR C1'],
  ['Itinerary', 'aɪˈtɪnərəri', 'Meaning in TOEIC business travel section:', 'Rencana jadwal perjalanan terperinci', 'Tanda terima pajak', 'Surat pengunduran diri', 'Laporan laba rugi', 'rencana perjalanan', 'planned travel route/schedule', 'Check your updated flight itinerary before departure.', 'itinerary = jadwal rute perjalanan.', 2, 'vocab', 'TOEIC B1'],
  ['Had you informed us earlier, we ( ＿＿ ) arranged transport.', '3rd conditional', 'Inverted 3rd Conditional (unreal past, C1):', 'could have', 'can', 'will have', 'would', 'tentu sudah bisa menyiapkan', 'could have arranged', 'Had they trained harder, they would have won.', 'Had + S + V3, S + would/could + have + V3.', 3, 'grammar', 'CEFR C1'],
  ['Which sentence is grammatically accurate?', 'clarity', 'Choose the error-free TOEIC statement:', 'The equipment needs to be calibrated weekly.', 'The equipments needs calibrated weekly.', 'The equipment need to calibrating weekly.', 'Equipments needs be calibrated weekly.', 'peralatan perlu dikalibrasi', 'equipment is uncountable', 'Much new equipment was installed today.', '"equipment" adalah uncountable noun (tanpa -s).', 2, 'reading', 'TOEIC B2'],
  ['Reimburse', 'ˌriːɪmˈbɜːrs', 'Meaning in corporate expense policies:', 'Mengganti biaya yang telah dikeluarkan', 'Menolak permintaan cuti', 'Memotong gaji pokok', 'Menyewa kantor baru', 'mengganti uang (reimburse)', 'repay money spent', 'The company will reimburse travel receipts within 7 days.', 'reimburse = mengganti biaya dinas.', 2, 'vocab', 'TOEIC B2'],
  ['Consistently high scores depend ( ＿＿ ) steady daily review.', 'preposition', 'Standard verb-preposition collocation:', 'on', 'at', 'for', 'by', 'bergantung pada latihan rutin', 'depend on', 'Results depend on consistent effort.', 'depend on / rely on.', 1, 'grammar', 'CEFR A2'],
  ['Look out vs Look forward to: I look forward to ( ＿＿ ) you.', 'gerund', 'Phrase ending in preposition "to" takes a gerund:', 'meeting', 'meet', 'met', 'be meet', 'menantikan bertemu Anda', 'look forward to meeting you', 'We look forward to receiving your feedback.', 'look forward to + V-ing (bukan V1).', 2, 'grammar', 'CEFR B1'],
  ['Ubiquitous', 'juːˈbɪkwɪtəs', 'Meaning in IELTS / TOEFL reading texts:', 'Ada di mana-mana (sangat umum)', 'Sangat langka ditemukan', 'Tidak masuk akal', 'Sudah ketinggalan zaman', 'ada di mana-mana', 'present everywhere', 'Smartphones have become ubiquitous in modern cities.', 'ubiquitous = omnipresent (sangat lumrah ditemui).', 3, 'vocab', 'CEFR C1'],
  ['"Unlike fossil fuels, solar output fluctuates with weather."', 'reading inference', 'What limitation of solar energy is stated?', 'Its power level varies depending on weather', 'It produces more pollution than coal', 'It never works during summer', 'It costs nothing to maintain', 'produksinya berubah sesuai cuaca', 'output depends on weather', 'Solar output drops on heavily overcast days.', 'Notice "fluctuates with weather" = varies.', 3, 'reading', 'IELTS B2'],
  ['"Candidates must hold valid ID at check-in."', 'notice comprehension', 'What is required during check-in?', 'Bring an active official identification card', 'Arrive exactly three hours early', 'Pay in cash only', 'Submit a handwritten essay', 'membawa tanda pengenal sah', 'present valid ID', 'Candidates must bring a passport or national ID card.', 'Notice signs test precision reading in TOEIC/CEFR.', 1, 'reading', 'CEFR A2'],
  ['Were they to renegotiate the clause, both parties ( ＿＿ ) benefit.', 'C2 inversion', 'Formal inverted 2nd Conditional (CEFR C1/C2):', 'would', 'will', 'had', 'are', 'keduanya akan mendapat manfaat', 'both parties would benefit', 'Were the policy to change, users would adapt.', 'Were + S + to V = struktur kondisional resmi tanpa "If".', 4, 'grammar', 'CEFR C1'],
  ['Read between the lines', 'idiom C2', 'Native idiomatic meaning when analyzing subtle writing:', 'Understand an implied or unstated meaning', 'Count exact margins on a contract page', 'Erase handwritten drafts quickly', 'Quote every paragraph word for word', 'memahami makna tersirat', 'grasp implicit meaning', 'When reading diplomatic statements, you must read between the lines.', 'Idiom penutur asli untuk menangkap pesan tersirat.', 5, 'reading', 'CEFR C2'],
  ['The CEO addressed the elephant in the room during the town hall.', 'idiom C2', 'What does "the elephant in the room" mean in native English?', 'An obvious major issue everyone avoids discussing', 'A luxury mascot displayed in the lobby', 'An unexpected profit from overseas sales', 'A minor typographical error in slides', 'masalah besar nyata yang sengaja dihindari', 'obvious awkward problem everyone avoids mentioning', 'Let us stop ignoring budget cuts and face the elephant in the room.', 'Ungkapan idiomatik penutur asli C2 dalam diskusi strategis.', 5, 'vocab', 'CEFR Native'],
  ['Circumvent', 'ˌsɜːrkəmˈvent', 'Exact formal meaning in C2 legal/policy prose:', 'Find a clever way around a rule or obstacle', 'Summarize a long report in three bullets', 'Measure the radius of an oval track', 'Approve an overdue budget immediately', 'mengakali / menghindari aturan', 'bypass or find a way around', 'Robust validation prevents users from circumventing limits.', 'Kosakata C1–C2 tingkat lanjut untuk teks kebijakan.', 4, 'vocab', 'CEFR C2'],
];

const ID_ROWS: RawRow[] = [
  ['Selamat pagi, apa kabar?', 'bipa 1', 'Respons baku & ramah saat disapa pagi hari (BIPA 1):', 'Selamat pagi, kabar saya baik!', 'Saya pergi besok jam lima.', 'Tidak, ini buku merah.', 'Harganya sepuluh ribu.', 'balasan kabar baik', 'good morning, I am fine', 'Selamat pagi, Pak! Kabar saya baik, terima kasih.', 'Sapaan formal standar BIPA tingkat pemula.', 1, 'vocab', 'BIPA 1'],
  ['Saya ( ＿＿ ) kopi setiap pagi.', 'prefiks me-', 'Bentuk kata kerja aktif baku dari dasar "minum":', 'minum', 'meminumkan', 'diminum', 'terminum', 'minum kopi', 'drink coffee', 'Ayah minum teh hangat sebelum bekerja.', '"minum" berobjek langsung dalam ragam wajar.', 1, 'grammar', 'BIPA 1'],
  ['Buku itu ( ＿＿ ) oleh adik kemarin.', 'pasif di-', 'Lengkapi kalimat pasif baku bahasa Indonesia:', 'dibaca', 'membaca', 'terbaca', 'pembaca', 'dibaca oleh adik', 'was read by younger sibling', 'Surat ini ditulis oleh manajer.', 'Kalimat pasif dengan pelaku orang ketiga memakai di- + kata dasar.', 1, 'grammar', 'BIPA 1'],
  ['Permisi, di mana letak ( ＿＿ ) kereta api?', 'kosakata umum', 'Istilah tempat pemberhentian kereta api:', 'stasiun', 'bandara', 'pelabuhan', 'apotek', 'stasiun kereta', 'train station', 'Kita bertemu di Stasiun Gambir pukul delapan.', 'stasiun = kereta; bandara = pesawat; pelabuhan = kapal.', 1, 'vocab', 'BIPA 1'],
  ['Ibu sedang ( ＿＿ ) nasi goreng di dapur.', 'imbuhan me-', 'Kata kerja aktif dari kata dasar "masak":', 'memasak', 'termasak', 'masakan', 'dimasak', 'sedang memasak', 'cooking fried rice', 'Koki itu memasak hidangan spesial.', 'Prefiks me- + masak = memasak.', 1, 'grammar', 'BIPA 1'],
  ['Kata Baku KBBI', 'ejaan resmi', 'Manakah penulisan kata baku sesuai KBBI / EYD V?', 'Apotek', 'Apotik', 'Analisa', 'Resiko', 'Apotek (bukan Apotik)', 'Pharmacy (standard spelling)', 'Beli obat hanya di apotek resmi.', 'Baku: apotek, analisis, risiko, sistem, praktik.', 2, 'vocab', 'UKBI Madya'],
  ['Kata Baku KBBI II', 'ejaan resmi', 'Manakah bentuk penulisan kata baku yang benar?', 'Aktivitas & Kualitas', 'Aktifitas & Kwalitas', 'Aktivitas & Kwalitas', 'Aktifitas & Kualitas', 'Aktivitas & Kualitas', 'Activity & Quality (standard)', 'Aktivitas olahraga meningkatkan kualitas tidur.', 'Bukan aktifitas/kwalitas, melainkan aktivitas/kualitas.', 2, 'vocab', 'UKBI Madya'],
  ['Walaupun hujan deras, acara tetap berjalan lancar.', 'konjungsi', 'Konjungsi "walaupun" menyatakan hubungan:', 'Pertentangan / konsesif', 'Sebab akibat langsung', 'Pilihan alternatif', 'Urutan kronologis', 'hubungan pertentangan', 'concessive contrast', 'Meskipun lelah, ia tetap menyelesaikan laporan.', 'Walaupun / meskipun menandai pertentangan.', 2, 'grammar', 'BIPA 3'],
  ['Para hadirin sekalian dimohon duduk.', 'efektivitas kalimat', 'Perbaikan agar kalimat di atas efektif dan hemat kata (UKBI):', 'Hadirin dimohon duduk.', 'Semua para hadirin dimohon duduk.', 'Para-para hadirin silakan duduk.', 'Hadirin sekalian semua duduklah.', 'menghilangkan pleonasme', 'remove redundant plural words', 'Hadirin dimohon tenang sebelum rapat dimulai.', 'Kata "hadirin" sudah bermakna jamak; tidak perlu "para" atau "sekalian".', 2, 'grammar', 'UKBI Madya'],
  ['Tolong ( ＿＿ ) formulir ini sebelum jam tiga.', 'sufiks -kan', 'Bentuk imperatif halus dari kata "serah" + imbuhan:', 'serahkan', 'menyerah', 'tersrah', 'perserah', 'serahkan formulir', 'submit this form', 'Silakan serahkan berkas ke meja pendaftaran.', 'Sufiks -kan membentuk kata kerja transitif perintah.', 2, 'grammar', 'BIPA 2'],
  ['Rumah sakit itu terletak ( ＿＿ ) sebelah kantor pos.', 'preposisi', 'Kata depan penunjuk lokasi yang tepat:', 'di', 'ke', 'dari', 'pada', 'terletak di samping', 'located next to', 'Sekolah saya berada di Jalan Sudirman.', '"di" untuk posisi statis; "ke" untuk arah tujuan.', 1, 'grammar', 'BIPA 1'],
  ['Tanggung jawab', 'frasa baku', 'Penulisan gabungan kata berimbuhan yang tepat sesuai EYD:', 'mempertanggungjawabkan', 'mempertanggung jawabkan', 'memper tanggungjawabkan', 'mempertanggung-jawabkan', 'digabung jika berimbuhan awal+akhir', 'joined when taking both prefix & suffix', 'Ia harus mempertanggungjawabkan pilihannya.', 'Jika mendapat prefiks dan sufiks sekaligus, ditulis serangkai.', 3, 'script', 'UKBI Unggul'],
  ['"Dengan demikian, efisiensi kerja meningkat."', 'kohesi', 'Fungsi frasa "Dengan demikian" dalam paragraf resmi:', 'Penanda simpulan akibat uraian sebelumnya', 'Penanda contoh tambahan', 'Penanda sanggahan keras', 'Penanda waktu lampau', 'kata transisi kesimpulan', 'concluding transition phrase', 'Dengan demikian, target tahunan dapat tercapai tepat waktu.', 'Oleh karena itu / Dengan demikian menyimpulkan gagasan.', 3, 'reading', 'UKBI Unggul'],
  ['Tamu negara disambut dengan upacara ( ＿＿ ).', 'kosakata resmi', 'Kosakata baku untuk penyambutan tamu kehormatan:', 'kenegaraan', 'perkawinan', 'perlombaan', 'keuangan', 'upacara kenegaraan', 'state ceremony', 'Protokol kenegaraan berjalan khidmat.', 'ke-an + negara = kenegaraan.', 2, 'vocab', 'BIPA 4'],
  ['Jangan lupa membawa payung ( ＿＿ ) cuaca mendung.', 'konjungsi sebab', 'Konjungsi sebab yang tepat untuk melengkapi:', 'karena', 'sehingga', 'tetapi', 'agar', 'karena cuaca mendung', 'because it is cloudy', 'Dia pulang cepat karena sakit kepala.', 'karena menandai alasan; sehingga menandai akibat.', 1, 'grammar', 'BIPA 2'],
  ['Apakah Anda ( ＿＿ ) mencoba rendang Padang?', 'aspek pengalaman', 'Kata penanda pengalaman dalam BIPA 2:', 'pernah', 'sedang', 'masih', 'belum ada', 'pernah mencoba', 'have ever tried', 'Saya sudah pernah berkunjung ke Yogyakarta.', 'pernah menyatakan pengalaman yang sudah dialami.', 1, 'grammar', 'BIPA 2'],
  ['Pengumuman: Seluruh peserta wajib hadir 15 menit sebelumnya.', 'pemahaman teks', 'Isi utama pengumuman UKBI ini:', 'Peserta harus datang lebih awal 15 menit', 'Peserta boleh terlambat 15 menit', 'Acara dibatalkan mendadak', 'Hanya panitia yang hadir', 'kewajiban datang tepat/awal', 'mandatory early arrival', 'Peserta harap tiba sebelum pukul 07.45 WIB.', 'Teks pengumuman menguji ketepatan informasi.', 1, 'reading', 'BIPA 3'],
  ['Besar pasak daripada tiang.', 'peribahasa', 'Makna peribahasa Nusantara ini:', 'Pengeluaran lebih besar daripada pendapatan', 'Rumah yang terlalu sempit', 'Orang tua lebih bijak dari anak', 'Pekerjaan berat terasa ringan', 'boros melebihi pemasukan', 'spending exceeds income', 'Hidup hemat agar tidak besar pasak daripada tiang.', 'Sering keluar pada ujian BIPA 5–6 & UKBI.', 3, 'vocab', 'BIPA 5'],
  ['Komprehensif', 'serapan baku', 'Arti kata serapan baku dalam teks ilmiah Indonesia:', 'Bersifat menyeluruh dan luas', 'Bersifat rahasia pribadi', 'Hanya berlaku sementara', 'Sangat sulit dipahami', 'menyeluruh / lengkap', 'comprehensive / thorough', 'Tim menyusun kajian komprehensif sebelum rilis.', 'Sering muncul dalam teks UKBI tingkat Unggul.', 3, 'vocab', 'UKBI Unggul'],
  ['Manakah kalimat berpola Subjek–Predikat–Objek yang utuh?', 'sintaksis', 'Pilih kalimat berita yang lengkap tanpa kehilangan subjek:', 'Mahasiswa mendiskusikan makalah itu.', 'Di kampus mendiskusikan makalah itu.', 'Untuk semua mahasiswa agar hadir.', 'Yang memakai baju biru itu.', 'kalimat lengkap S-P-O', 'complete S-V-O sentence', 'Mahasiswa menyusun laporan akhir dengan teliti.', 'Pemakaian preposisi "di/untuk" di awal menghilangkan fungsi Subjek.', 2, 'grammar', 'UKBI Madya'],
  ['Ketidakstabilan', 'morfologi', 'Kata dasar pembentuk dari kata berimbuhan ini adalah:', 'stabil', 'tabil', 'ketidak', 'kestabilan', 'kata dasar: stabil', 'root word: stabil', 'Ketidakstabilan cuaca memengaruhi jadwal pelayaran.', 'Ke- + tidak + stabil + -an = ketidakstabilan.', 2, 'script', 'BIPA 4'],
  ['Kami mohon maaf atas ( ＿＿ ) yang terjadi.', 'kosakata kerja', 'Kata benda resmi yang tepat untuk kalimat layanan pelanggan:', 'ketidaknyamanan', 'senyaman', 'menyamankan', 'nyaman-nyaman', 'ketidaknyamanan', 'inconvenience', 'Terima kasih atas pengertian Anda atas ketidaknyamanan ini.', 'Frasa baku layanan formal berbahasa Indonesia.', 2, 'vocab', 'BIPA 4'],
  ['Jika anggaran disetujui, proyek ( ＿＿ ) bulan depan.', 'pengandaian', 'Kata aspek masa depan yang wajar dalam proposal:', 'akan dimulai', 'sudah berakhir', 'sedang gagal', 'pernah berhenti', 'akan dimulai bulan depan', 'will begin next month', 'Pembangunan jalur baru akan dimulai pada awal kuartal.', 'Kalimat syarat "Jika..., ... akan..."', 2, 'grammar', 'BIPA 3'],
  ['Mempererat tali silaturahmi', 'ungkapan budaya', 'Arti ungkapan sosial ini dalam masyarakat Indonesia:', 'Memperkuat hubungan persaudaraan/kekeluargaan', 'Memutus kerja sama bisnis', 'Menjual perlengkapan tali', 'Menghindari pertemuan tatap muka', 'mempererat persaudaraan', 'strengthen social bonds', 'Acara halalbihalal bertujuan mempererat tali silaturahmi.', 'Kosakata budaya utama tingkat BIPA 5–6.', 4, 'reading', 'BIPA 6'],
  ['Besar pasak daripada tiang — versi laras UKBI Istimewa:', 'peribahasa lanjutan', 'Manakah pasangan peribahasa "Mengharapkan sesuatu yang belum pasti lalu membuang yang sudah pasti"?', 'Burung terbang dipipiskan lada', 'Air beriak tanda tak dalam', 'Bagai pinang dibelah dua', 'Sudah jatuh tertimpa tangga', 'mengharap hasil belum pasti', 'counting chickens before they hatch', 'Jangan seperti burung terbang dipipiskan lada sebelum kontrak resmi turun.', 'Ungkapan klasik Melayu-Indonesia dalam ujian UKBI Istimewa.', 5, 'reading', 'UKBI Native'],
  ['Diskrepansi', 'laras ilmiah', 'Makna istilah serapan baku laras akademik Indonesia ini:', 'Ketidaksesuaian atau perbedaan mencolok antara dua data', 'Kesepakatan penuh antarlembaga', 'Jadwal pengarsipan dokumen negara', 'Penyeragaman standar mutu produk', 'perbedaan / ketidaksesuaian data', 'discrepancy / sharp mismatch', 'Audit menemukan diskrepansi angka pada laporan kuartal keempat.', 'Kosakata laras cendekia UKBI Unggul-Istimewa.', 4, 'vocab', 'UKBI Unggul'],
  ['Buah bibir', 'idiom natif', 'Arti ungkapan idiomatik penutur asli "menjadi buah bibir":', 'Menjadi topik pembicaraan banyak orang', 'Makanan penutup setelah makan malam', 'Ucapan terima kasih resmi di panggung', 'Orang yang sangat pendiam', 'menjadi perbincangan hangat', 'talk of the town', 'Kemenangan tim muda itu menjadi buah bibir di seluruh kota.', 'Idiom alami dalam wacana media Indonesia.', 5, 'vocab', 'BIPA Native'],
];

const DE_ROWS: RawRow[] = [
  ['Guten Morgen! Wie geht es Ihnen?', 'formal', 'Höfliche Antwort auf Goethe A1-Niveau:', 'Mir geht es gut, danke!', 'Ich bin zwanzig Jahre.', 'Das Buch liegt dort.', 'Nein, am Montag.', 'Saya baik, terima kasih', 'I am doing well, thank you!', 'Guten Tag! Mir geht es sehr gut, danke der Nachfrage.', 'Ihnen = Sie (sopan formal).', 1, 'vocab', 'Goethe A1'],
  ['Ich möchte bitte ( ＿＿ ) Kaffee bestellen.', 'Akkusativ', 'Maskuliner Artikel im Akkusativ ("einen/eine/ein" für der Kaffee):', 'einen', 'ein', 'eine', 'einem', 'memesan secangkir kopi', 'order a coffee', 'Ich trinke jeden Morgen einen Kaffee.', 'bestellen memicu Akkusativ: der -> einen.', 1, 'grammar', 'Goethe A1'],
  ['Wo wohnst du? — Ich ( ＿＿ ) in Berlin.', 'Präsens', 'Korrekte Konjugation für "ich":', 'wohne', 'wohnst', 'wohnt', 'wohnen', 'tinggal di Berlin', 'live in Berlin', 'Meine Schwester wohnt in München.', 'Akhiran konjugasi Präsens untuk "ich" adalah -e.', 1, 'grammar', 'Goethe A1'],
  ['Der Zug fährt um 8 Uhr ( ＿＿ ).', 'Trennbares Verb', 'Vorsilbe des trennbaren Verbs "abfahren" (berangkat):', 'ab', 'an', 'auf', 'mit', 'kereta berangkat pukul 8', 'the train departs at 8', 'Wann fährt der nächste ICE ab?', 'abfahren -> fährt ... ab (berangkat).', 1, 'grammar', 'Goethe A2'],
  ['Das Mädchen liest ( ＿＿ ) Buch.', 'Artikel', 'Unbestimmter Artikel im Akkusativ für "das Buch" (neutrum):', 'ein', 'einen', 'eine', 'einer', 'membaca sebuah buku', 'reading a book', 'Er kauft ein neues Buch.', 'Neutrum das/ein sama bentuknya di Nominativ dan Akkusativ.', 1, 'grammar', 'Goethe A1'],
  ['Umlaut: ä, ö, ü', 'Aussprache', 'Welches Wort enthält einen Umlaut für "Bäcker" (tukang roti)?', 'Bäcker', 'Backer', 'Becker', 'Bocker', 'huruf ber-Umlaut ä/ö/ü', 'umlaut vowels ä, ö, ü', 'Der Bäcker öffnet früh am Morgen.', 'Umlaut mengubah pelafalan a/o/u -> ä/ö/ü dan sering menjadi penanda jamak (Buch -> Bücher).', 1, 'script', 'Goethe A1'],
  ['Ich helfe ( ＿＿ ) Kollegin bei dem Projekt.', 'Dativ', 'Das Verb "helfen" verlangt immer den Dativ (die Kollegin -> ?):', 'der', 'die', 'das', 'den', 'membantu rekan kerja wanita', 'help the female colleague', 'Kannst du mir bitte helfen?', 'helfen + Dativ: die (feminin) -> der.', 2, 'grammar', 'Goethe A2'],
  ['Gestern ( ＿＿ ) wir das Museum besucht.', 'Perfekt', 'Hilfsverb für "besuchen" im Perfekt:', 'haben', 'sind', 'werden', 'hatten', 'kemarin kami mengunjungi museum', 'yesterday we visited the museum', 'Ich habe meine Großeltern besucht.', 'besuchen (kata kerja transitif) memakai haben + Partizip II.', 1, 'grammar', 'Goethe A2'],
  ['Ich bin spät aufgestanden, ( ＿＿ ) der Wecker nicht geklingelt hat.', 'Nebensatz', 'Konjunktion für Begründung mit Verb am Ende:', 'weil', 'denn', 'aber', 'oder', 'karena alarm tidak berbunyi', 'because the alarm did not ring', 'Er bleibt zu Hause, weil er Fieber hat.', 'Setelah "weil", kata kerja terkonjugasi pindah ke akhir klausa.', 2, 'grammar', 'Goethe B1'],
  ['Die Sehenswürdigkeit', 'Wortschatz', 'Was bedeutet dieses Nomen im Tourismus (Goethe B1)?', 'Tempat wisata terkenal', 'Perpustakaan kota', 'Pekerjaan rumah tangga', 'Asuransi kesehatan', 'objek wisata menarik', 'tourist attraction', 'Das Brandenburger Tor ist eine berühmte Sehenswürdigkeit.', 'sehen + würdig = layak dilihat (objek wisata).', 2, 'vocab', 'Goethe B1'],
  ['Wenn ich mehr Zeit ( ＿＿ ), würde ich nach Japan fliegen.', 'Konjunktiv II', 'Irrealer Wunsch in der Gegenwart (haben):', 'hätte', 'habe', 'hatte', 'werde', 'andaikan punya lebih banyak waktu', 'if I had more time', 'Wenn es nicht regnen würde, gingen wir spazieren.', 'Konjunktiv II dari haben adalah hätte.', 2, 'grammar', 'Goethe B1'],
  ['( ＿＿ ) des schlechten Wetters fand das Konzert statt.', 'Genitiv', 'Präposition "Trotz" verlangt den Genitiv ("Walaupun cuaca buruk"):', 'Trotz', 'Wegen', 'Während', 'Ohne', 'meskipun cuaca buruk', 'despite the bad weather', 'Trotz der Kälte gingen alle nach draußen.', 'Trotz + Genitiv = meskipun.', 3, 'grammar', 'Goethe B2'],
  ['Die Besprechung wurde auf morgen ( ＿＿ ).', 'Beruf B2', 'Passendes Verb für "ditunda ke besok":', 'verschoben', 'vergessen', 'verboten', 'verloren', 'rapat diundur ke besok', 'meeting was postponed', 'Leider müssen wir den Termin verschieben.', 'verschieben = menjadwalkan ulang / menunda.', 2, 'vocab', 'Goethe B2'],
  ['Je öfter man übt, ( ＿＿ ) sicherer spricht man.', 'Doppelkonjunktion', 'Zweiter Teil von "je ...":', 'desto', 'als', 'wie', 'sondern', 'semakin sering berlatih, semakin lancar', 'the more you practice, the better you speak', 'Je früher wir losfahren, desto schneller sind wir da.', 'je + Komparativ..., desto + Komparativ...', 3, 'grammar', 'Goethe B2'],
  ['Die Bewerbung', 'Arbeitswelt', 'Was schickt man an eine Firma, um eine Stelle zu bekommen?', 'Lamaran kerja', 'Faktur pajak', 'Resep dokter', 'Tiket terusan', 'surat lamaran kerja', 'job application', 'Bitte senden Sie Ihre Bewerbung bis Freitag per E-Mail.', 'sich bewerben -> die Bewerbung.', 2, 'vocab', 'Goethe B1'],
  ['Der Bericht ( ＿＿ ) bis morgen abgegeben werden.', 'Passiv Modal', 'Präsens Passiv mit Modalverb "müssen":', 'muss', 'müssen', 'musst', 'müsst', 'laporan harus diserahkan besok', 'report must be submitted', 'Die Aufgaben müssen pünktlich erledigt werden.', 'Modalverb (muss) + ... + Partizip II + werden.', 2, 'grammar', 'Goethe B1'],
  ['Umweltfreundlich', 'Leseverstehen', 'Was bedeutet dieses Adjektiv in Sachtexten?', 'Ramah lingkungan', 'Berbiaya sangat tinggi', 'Berbahaya bagi kesehatan', 'Sulit diperbaiki', 'ramah lingkungan', 'environmentally friendly', 'Fahrradfahren ist sehr umweltfreundlich.', 'Umwelt (lingkungan) + freundlich (ramah).', 2, 'reading', 'Goethe B1'],
  ['Der Mann, ( ＿＿ ) dort steht, ist unser neuer Chef.', 'Relativsatz', 'Relativpronomen im Nominativ maskulin ("yang"): ', 'der', 'die', 'das', 'dem', 'pria yang berdiri di sana', 'the man who is standing there', 'Das Haus, das wir kaufen, ist alt.', 'Maskulin Nominativ relasi = der.', 2, 'grammar', 'Goethe B1'],
  ['Achten Sie bitte darauf, die Tür ( ＿＿ ).', 'Infinitivsatz', 'Korrekter Infinitiv mit "zu" bei trennbarem Verb "abschließen":', 'abzuschließen', 'zu abschließen', 'abgeschlossen', 'abschließen zu', 'mengunci pintu', 'to lock the door', 'Vergiss nicht, den Computer auszuschalten!', 'Kata "zu" diselipkan di antara awalan & kata dasar: ab + zu + schließen.', 3, 'grammar', 'Goethe B2'],
  ['Der Fachkräftemangel', 'C1 Lexik', 'Bedeutung dieses häufigen Prüfungsbegriffs (Goethe C1):', 'Kekurangan tenaga kerja terampil', 'Kelebihan stok bahan baku', 'Penurunan suku bunga bank', 'Kenaikan harga bahan bakar', 'kelangkaan tenaga ahli', 'shortage of skilled workers', 'Viele Branchen leiden unter dem Fachkräftemangel.', 'Fachkräfte (tenaga ahli) + Mangel (kekurangan).', 3, 'reading', 'Goethe C1'],
  ['Ich freue mich ( ＿＿ ) deinen Besuch!', 'Verb + Präposition', 'Welche Präposition nutzt man für Zukünftiges ("menantikan")?', 'auf', 'über', 'mit', 'von', 'menantikan kunjunganmu', 'looking forward to your visit', 'Wir freuen uns sehr auf den Urlaub.', 'sich freuen auf (masa depan) vs über (sekarang/sudah terjadi).', 2, 'grammar', 'Goethe A2'],
  ['"Es ist ratsam, frühzeitig einen Termin zu vereinbaren."', 'Lesen', 'Was empfiehlt dieser Satz?', 'Sebaiknya buat janji jauh-jauh hari', 'Janji temu dibatalkan otomatis', 'Kantor tutup tanpa pemberitahuan', 'Datanglah tanpa membuat janji', 'disarankan buat janji lebih awal', 'advisable to book early', 'Für das Konsulat ist ein früher Termin ratsam.', 'ratsam = empfehlenswert (dianjurkan).', 3, 'reading', 'Goethe C1'],
  ['Nachhaltigkeit', 'C1 Thema', 'Schlüsselwort für langfristige Ökologie & Wirtschaft:', 'Keberlanjutan (Sustainability)', 'Kecepatan internet', 'Ketidakhadiran karyawan', 'Perbedaan pendapat', 'keberlanjutan', 'sustainability', 'Nachhaltigkeit spielt heute in jedem Unternehmen eine große Rolle.', 'Konsep sentral pada teks Goethe B2/C1.', 4, 'vocab', 'Goethe C1'],
  ['Entschuldigen Sie die Verspätung!', 'Alltag A1', 'Was sagt man, wenn man zu spät kommt?', 'Maaf atas keterlambatan saya!', 'Sampai jumpa besok pagi!', 'Saya ingin membayar sekarang.', 'Di mana stasiun terdekat?', 'minta maaf terlambat', 'apologize for being late', 'Entschuldigen Sie bitte, der Bus hatte Verspätung.', 'Ungkapan sopan wajib tingkat pemula.', 1, 'vocab', 'Goethe A1'],
  ['Der Minister behauptet, er ( ＿＿ ) von den Plänen nichts gewusst.', 'Konjunktiv I', 'Indirekte Rede im Journalismus (Goethe C1/C2, Konjunktiv I von "haben"):', 'habe', 'hatte', 'hätte', 'wird', 'katanya ia tidak tahu menahu', 'claims he knew nothing (reported)', 'Die Sprecherin betonte, das Team habe alles rechtzeitig geprüft.', 'Berita resmi Jerman memakai Konjunktiv I (habe/sei) untuk kutipan tak langsung.', 4, 'grammar', 'Goethe C1'],
  ['Den Nagel auf den Kopf treffen', 'Redewendung C2', 'Was bedeutet diese deutsche Redewendung?', 'Tepat sekali mengenai sasaran/inti masalah', 'Menghabiskan waktu dengan hal sia-sia', 'Menolak mengakui kesalahan diri sendiri', 'Menunda keputusan penting hingga besok', 'tepat sekali mengenai sasaran', 'hit the nail on the head', 'Mit deiner Analyse hast du den Nagel auf den Kopf getroffen.', 'Ungkapan penutur asli (Muttersprache) Jerman.', 5, 'vocab', 'Goethe Native'],
  ['Es versteht sich von selbst, dass Pünktlichkeit zählt.', 'Gehoben C2', 'Bedeutung von "sich von selbst verstehen":', 'Sudah semestinya / tak perlu dipertanyakan lagi', 'Hanya dipahami oleh ahli bahasa tertentu', 'Sangat sulit dijelaskan kepada pemula', 'Terjadi secara kebetulan belaka', 'sudah semestinya / sudah jelas', 'goes without saying', 'Es versteht sich von selbst, dass Verträge eingehalten werden.', 'Frasa formal baku level C2.', 5, 'reading', 'Goethe C2'],
];

const NL_ROWS: RawRow[] = [
  ['Goedemorgen! Hoe gaat het met u?', 'basis', 'Beleefd antwoord in het Nederlands (NT2 A1):', 'Het gaat goed, dank u wel!', 'Ik woon in Utrecht.', 'Dat kost vijf euro.', 'Ja, om acht uur.', 'Baik, terima kasih!', 'I am fine, thank you!', 'Goedemiddag, met mij gaat het prima!', 'u = sapaan formal (Anda).', 1, 'vocab', 'NT2 A1'],
  ['( ＿＿ ) huis is heel groot en licht.', 'Lidwoord', 'Kies het juiste bepaalde lidwoord bij "huis" (onzijdig):', 'Het', 'De', 'Een', 'Die', 'rumah itu besar', 'the house is very big', 'Het nieuwe huis staat in Amsterdam.', '"huis" adalah het-woord (netral).', 1, 'grammar', 'NT2 A1'],
  ['Morgen ( ＿＿ ) ik met de trein naar Delft.', 'Inversie V2', 'Zet de persoonsvorm op plaats 2 (inversie na tijdsbepaling):', 'ga', 'ik ga', 'gaat', 'gaan', 'besok saya naik kereta ke Delft', 'tomorrow I go by train', 'Vandaag werk ik thuis.', 'Dalam bahasa Belanda, verba finit selalu di posisi ke-2 (V2).', 1, 'grammar', 'NT2 A2'],
  ['De trein vertrekt van ( ＿＿ ) 4.', 'vervoer', 'Nederlands woord voor peron / platform:', 'spoor', 'kantoor', 'winkel', 'ziekenhuis', 'berangkat dari jalur/peron 4', 'departs from track 4', 'De intercity naar Rotterdam vertrekt van spoor 6.', 'spoor / perron sering muncul di NT2.', 1, 'vocab', 'NT2 A1'],
  ['IJsselmeer / rijden', 'Spelling', 'Hoe spreek je de typische Nederlandse tweeklank "ij" uit?', 'als "ei" (ai/ei)', 'als "oe" (u)', 'als "eu"', 'als "aa"', 'bunyi diftong ij/ei', 'diphthong pronounced like ei', 'Ik rijd op mijn fiets door de stad.', 'ij dan ei memiliki bunyi identik dalam bahasa Belanda baku.', 1, 'script', 'NT2 A1'],
  ['Gisteren ( ＿＿ ) wij het museum bezocht.', 'Voltooid deelwoord', 'Kies het juiste hulpwerkwoord bij "bezoeken":', 'hebben', 'zijn', 'worden', 'zullen', 'kemarin kami mengunjungi museum', 'yesterday we visited', 'Ik heb mijn vrienden gezien.', 'bezoeken menggunakan hulpwerkwoord hebben.', 2, 'grammar', 'NT2 A2'],
  ['Ik bel je vanavond even ( ＿＿ ).', 'Scheidbaar werkwoord', 'Maak het werkwoord "opbellen" compleet:', 'op', 'aan', 'in', 'uit', 'meneleponmu nanti malam', 'call you up tonight', 'Wanneer ruim je je kamer op?', 'opbellen -> ik bel ... op.', 2, 'grammar', 'NT2 A2'],
  ['Zij leert Nederlands ( ＿＿ ) ze in Leiden wil studeren.', 'Voegwoord', 'Voegwoord voor reden ("omdat" -> werkwoord achteraan):', 'omdat', 'want', 'maar', 'dus', 'karena dia ingin kuliah di Leiden', 'because she wants to study', 'Hij blijft binnen omdat het regent.', 'omdat menempatkan verba di akhir anak kalimat; want koordinatif.', 2, 'grammar', 'NT2 B1'],
  ['De vergadering is ( ＿＿ ) naar volgende week.', 'Zakelijk', 'Passend werkwoord voor uitstellen / verplaatsen:', 'verplaatst', 'vergeten', 'verloren', 'verkocht', 'rapat dipindahkan ke minggu depan', 'meeting moved to next week', 'We moeten de afspraak helaas verplaatsen.', 'verplaatsen = menggeser jadwal.', 2, 'vocab', 'CNaVT B1'],
  ['Ik ben het helemaal met jou ( ＿＿ ).', 'Uitdrukking', 'Vaste uitdrukking voor "setuju sepenuhnya":', 'eens', 'klaar', 'kwijt', 'boos', 'sependapat denganmu', 'agree completely with you', 'Bent u het eens met dit voorstel?', 'het eens zijn met iemand = setuju dengan seseorang.', 2, 'vocab', 'NT2 B1'],
  ['( ＿＿ ) staan twee fietsen voor de deur.', 'Gebruik van er', 'Plaatsbepalend woord bij een onbepaald onderwerp:', 'Er', 'Het', 'Daarheen', 'Zij', 'ada dua sepeda di depan pintu', 'there are two bikes', 'Er is nog genoeg koffie in de pot.', '"Er" dipakai untuk menyatakan keberadaan subjek tak tentu.', 2, 'grammar', 'NT2 A2'],
  ['Als ik meer tijd had, ( ＿＿ ) ik elke dag sporten.', 'Irrealis', 'Hulpwerkwoord voor onwerkelijke voorwaarde (verleden vorm):', 'zou', 'zal', 'ben', 'heb', 'seandainya ada waktu, saya akan olahraga', 'I would exercise', 'Zou u mij even kunnen helpen?', 'zou/zouden = would dalam klausa pengandaian sopan.', 2, 'grammar', 'NT2 B1'],
  ['Ondanks de regen gingen we toch wandelen.', 'Betekenis', 'Wat drukt het woord "ondanks" uit?', 'Tegenstelling ("meskipun hujan")', 'Oorzaak ("akibat hujan")', 'Tijdsvolgorde ("setelah hujan")', 'Voorwaarde ("jika hujan")', 'meskipun hujan tetap jalan kaki', 'despite the rain we still walked', 'Ondanks het drukke werk blijft hij rustig.', 'ondanks = despite (berlawanan dengan wegens = karena).', 2, 'reading', 'CNaVT B1'],
  ['De overheid wil het openbaar vervoer ( ＿＿ ).', 'B2 Lexica', 'Welk werkwoord betekent "meningkatkan / verbeteren"?', 'verbeteren', 'verwijderen', 'verbieden', 'vertragen', 'memperbaiki transportasi umum', 'improve public transit', 'We willen onze service verder verbeteren.', 'verbeteren = memperbaiki/meningkatkan kualitas.', 3, 'vocab', 'NT2 B2'],
  ['Het rapport is gisteren door het team ( ＿＿ ).', 'Lijdende vorm', 'Passief voltooid ("telah diselesaikan"): ', 'afgerond', 'afronden', 'afrondt', 'afrondde', 'laporan diselesaikan kemarin', 'report was finalized', 'De opdracht wordt vandaag uitgevoerd.', 'Passief lampau: is + voltooid deelwoord.', 3, 'grammar', 'NT2 B2'],
  ['De duurzame energie', 'Thema B2', 'Wat betekent "duurzaam" in CNaVT B2-teksten?', 'Berkelanjutan / ramah lingkungan', 'Sangat mahal & langka', 'Sementara saja', 'Sulit dipercaya', 'energi berkelanjutan', 'sustainable energy', 'Nederland investeert veel in duurzame windenergie.', 'duurzaam = sustainable.', 3, 'vocab', 'CNaVT B2'],
  ['Wat betekent "Het maakt niet uit"?', 'Alltag', 'Dagelijkse uitdrukking:', 'Tidak masalah / tidak apa-apa', 'Saya tidak mengerti sama sekali', 'Tolong ulangi lebih pelan', 'Di mana pintu keluar?', 'tidak masalah', 'it does not matter', 'Geen probleem hoor, het maakt niet uit!', 'Ungkapan umum kehidupan sehari-hari.', 1, 'vocab', 'NT2 A1'],
  ['Hij loopt al tien jaar in Nederland ( ＿＿ ) hij spreekt vloeiend.', 'Voegwoord', 'Voegwoord met juiste verwoording:', 'en', 'hoewel', 'tenzij', 'indien', 'dan berbicara fasih', 'and speaks fluently', 'Ze werkt hard en boekt goede resultaten.', 'en = dan (penghubung setara).', 1, 'grammar', 'NT2 A1'],
  ['De sollicitatiebrief', 'Werk', 'Document dat je stuurt wanneer je op een baan reageert:', 'Surat lamaran kerja', 'Resi pengiriman barang', 'Kuitansi pembayaran sewa', 'Kartu pelajar', 'surat lamaran kerja', 'cover/application letter', 'Vergeet niet je cv en sollicitatiebrief op te sturen.', 'solliciteren = melamar pekerjaan.', 2, 'vocab', 'NT2 B1'],
  ['Je hoeft je niet te ( ＿＿ ); we hebben tijd genoeg.', 'Reflectief', 'Kies het juiste reflexieve werkwoord ("terburu-buru"):', 'haasten', 'verhuizen', 'herinneren', 'vervelen', 'tidak perlu terburu-buru', 'no need to hurry', 'Ik moet me nu haasten om de bus te halen.', 'zich haasten = terburu-buru.', 2, 'grammar', 'NT2 B1'],
  ['"Hoewel het project vertraging opliep, bleef de kwaliteit hoog."', 'Lezen B2', 'Wat is de kernboodschap van deze zin?', 'Proyek terlambat namun kualitas tetap tinggi', 'Proyek selesai cepat tanpa mutu', 'Tim membatalkan seluruh proyek', 'Kualitas turun akibat biaya rendah', 'meski tertunda mutu tetap terjaga', 'delayed yet high quality', 'Ondanks de vertraging werd het werk goed ontvangen.', 'vertraging oplopen = mengalami keterlambatan.', 3, 'reading', 'CNaVT B2'],
  ['Tenzij er nog vragen zijn, sluiten we de sessie.', 'C1/B2 Bindwoord', 'Betekenis van "tenzij":', 'Kecuali jika / apabila tidak', 'Selama waktu tersebut', 'Sebaliknya daripada itu', 'Karena alasan tersebut', 'kecuali jika ada pertanyaan', 'unless there are questions', 'We vertrekken om 9 uur, tenzij het hard stormt.', 'tenzij = unless.', 4, 'grammar', 'NT2 C1'],
  ['Gezelligheid', 'Cultuur', 'Typisch Nederlands begrip voor een warme, prettige sfeer:', 'Suasana hangat & akrab bersama', 'Kepadatan lalu lintas pagi', 'Peraturan resmi kantor', 'Tagihan listrik bulanan', 'kehangatan kebersamaan', 'cozy convivial togetherness', 'Bedankt voor de gezelligheid gisterenavond!', 'Konsep budaya kunci Belanda.', 2, 'vocab', 'NT2 B1'],
  ['Mag ik iets ( ＿＿ ) over de planning?', 'Beleefd', 'Correcte werkwoordsvorm na modaal werkwoord "mag":', 'vragen', 'vraag', 'vraagt', 'gevraagd', 'bolehkah saya bertanya sesuatu', 'may I ask something', 'Mag ik alstublieft het raam openen?', 'Setelah modalverb (mag/kan/wil) + hele werkwoord (infinitief).', 1, 'grammar', 'NT2 A1'],
  ['Met de deur in huis vallen', 'Spreekwoord C2', 'Betekenis van dit Nederlandse spreekwoord:', 'Langsung ke pokok pembicaraan tanpa basa-basi', 'Merusak pintu rumah tanpa sengaja', 'Datang terlambat ke acara resmi', 'Menutup rahasia rapat perusahaan', 'langsung ke inti pembicaraan', 'get straight to the point', 'Laat ik maar meteen met de deur in huis vallen: het plan is goedgekeurd.', 'Spreekwoord penutur asli Belanda (CNaVT/NT2 Native).', 5, 'vocab', 'NT2 Native'],
  ['Niettemin blijft voorzichtigheid geboden bij deze beslissing.', 'Formeel C1-C2', 'Betekenis en register van "niettemin":', 'Meskipun demikian / namun tetap (laras resmi)', 'Sebagai akibat langsung tanpa syarat', 'Hanya berlaku pada minggu pertama', 'Sebelum diskusi dimulai', 'meskipun demikian', 'nevertheless / nonetheless', 'De cijfers zijn gunstig; niettemin blijven we alert.', 'Kata hubung resmi laras akademik/C2.', 4, 'reading', 'CNaVT C1'],
  ['Door de bomen het bos niet meer zien', 'Idioom C2', 'Wanneer gebruik je deze uitdrukking?', 'Saat terlalu banyak detail hingga lupa gambaran besarnya', 'Saat tersesat di taman kota malam hari', 'Saat pohon di jalan menghalangi lampu lalu lintas', 'Saat menyelesaikan proyek tepat waktu', 'bingung karena terlalu banyak detail', 'cannot see the forest for the trees', 'Door alle regels zag de ondernemer door de bomen het bos niet meer.', 'Ungkapan klasik penutur asli Belanda.', 5, 'reading', 'NL Native'],
];

const AR_ROWS: RawRow[] = [
  ['السَّلَامُ عَلَيْكُمْ', 'as-salāmu ʿalaykum', 'Balasan salam standar paling sopan dalam Bahasa Arab:', 'وَعَلَيْكُمُ السَّلَامُ', 'إِلَى اللِّقَاءِ', 'شُكْرًا جَزِيلًا', 'مَعَ السَّلَامَةِ', 'semoga keselamatan atas kalian juga', 'and peace be upon you too', 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ.', 'Balasan wajib salam dalam pergaulan Arab.', 1, 'vocab', 'APT A1'],
  ['شُكْرًا جَزِيلًا', 'syukran jazīlan', 'Arti ungkapan terima kasih ini & respons wajarnya:', 'Terima kasih banyak (عَفْوًا)', 'Sampai jumpa besok', 'Saya tidak paham', 'Silakan masuk kamar', 'terima kasih banyak', 'thank you very much', 'شُكْرًا جَزِيلًا عَلَى مُسَاعَدَتِكَ.', 'عَفْوًا (afwan) = sama-sama.', 1, 'vocab', 'APT A1'],
  ['أَنَا طَالِبٌ فِي ( ＿＿ )', 'anā ṭālibun fī...', 'Pilih kata untuk "universitas":', 'الْجَامِعَةِ', 'الْمَطْبَخِ', 'السُّوقِ', 'الْمُسْتَشْفَى', 'mahasiswa di universitas', 'student at the university', 'أَدْرُسُ اللُّغَةَ الْعَرَبِيَّةَ فِي الْجَامِعَةِ.', 'Huruf jar فِي membuat isim sesudahnya majrur (kasrah).', 1, 'vocab', 'APT A1'],
  ['( ＿＿ ) كِتَابٌ جَدِيدٌ', '... kitābun jadīdun', 'Isim Isyarah (kata tunjuk) untuk benda maskulin tunggal "Ini":', 'هَذَا', 'هَذِهِ', 'تِلْكَ', 'هَؤُلَاءِ', 'ini adalah buku baru', 'this is a new book', 'هَذَا قَلَمٌ وَهَذِهِ مِسْطَرَةٌ.', 'كِتَابٌ adalah mudzakkar -> pakai هَذَا (hādzā).', 1, 'grammar', 'APT A1'],
  ['( ＿＿ ) مَدْرَسَةٌ كَبِيرَةٌ', '... madrasatun kabīratun', 'Isim Isyarah untuk benda feminin (تاء مربوطة ة) tunggal:', 'هَذِهِ', 'هَذَا', 'ذَلِكَ', 'أَنْتَ', 'ini adalah sekolah besar', 'this is a big school', 'هَذِهِ سَيَّارَةٌ سَرِيعَةٌ.', 'مَدْرَسَة berakhir ة (muannats) -> memakai هَذِهِ (hādzihi).', 1, 'grammar', 'APT A1'],
  ['بَيْتٌ / الْبَيْتُ', 'tanwīn vs alif-lām', 'Apa perbedaan tanda "ال" dengan tanwīn (ـٌ) pada kata benda Arab?', '"ال" menandai makna spesifik (tertentu) tanpa tanwīn', '"ال" hanya untuk kata kerja lampau', 'Tanwīn membuat kata menjadi jamak', 'Keduanya hanya untuk kota besar', 'makrifah (tertentu) vs nakirah', 'definite "the" vs indefinite "a"', 'الْكِتَابُ عَلَى الْمَكْتَبِ.', 'Dalam tata bahasa Arab, ال dan tanwīn tidak pernah bergabung.', 1, 'script', 'APT A1'],
  ['ذَهَبَ أَحْمَدُ إِلَى الْمَكْتَبَةِ أَمْسِ', 'fiʿil māḍī', 'Kata kerja ذَهَبَ menunjukkan bentuk waktu:', 'Lampau (Fi’il Madhi — telah pergi)', 'Sedang terjadi (Mudhori’)', 'Perintah (Amr)', 'Masa depan jauh', 'telah pergi kemarin', 'went to the library yesterday', 'كَتَبَ الطَّالِبُ الدَّرْسَ أَمْسِ.', 'Kata keterangan أَمْسِ (kemarin) berpasangan dengan Fi’il Madhi.', 1, 'grammar', 'APT A2'],
  ['يَكْتُبُ الطَّالِبُ الرِّسَالَةَ الآنَ', 'fiʿil muḍāriʿ', 'Bentuk waktu dari kata kerja يَكْتُبُ:', 'Sedang / akan menulis (Mudhori’)', 'Telah menulis minggu lalu', 'Jangan menulis!', 'Tulisan yang dicetak', 'sedang menulis sekarang', 'is writing the letter now', 'يَقْرَأُ أَخِي الْجَرِيدَةَ كُلَّ صَبَاحٍ.', 'Awalan يَـ pada fi’il menunjukkan mudhori’ (sekarang/rutin).', 2, 'grammar', 'APT A2'],
  ['كَيْفَ حَالُكَ؟ — بِخَيْرٍ وَ( ＿＿ )', 'kayfa ḥāluka', 'Kelanjutan frasa baku saat menjawab kabar:', 'الْحَمْدُ لِلَّهِ', 'مِنْ فَضْلِكَ', 'مَا اسْمُكَ', 'كَمِ السَّاعَةُ', 'baik, alhamdulillah', 'fine, praise be to God', 'أَنَا بِخَيْرٍ وَالْحَمْدُ لِلَّهِ، وَأَنْتَ؟', 'Respons natural sehari-hari di negara Arab.', 1, 'vocab', 'APT A1'],
  ['بَابُ ( ＿＿ ) مَفْتُوحٌ', 'iḍāfah', 'Dalam susunan Idhofah (mudhof ilaih majrur), pilih bentuk yang benar untuk "pintu kelas":', 'الْفَصْلِ', 'الْفَصْلُ', 'الْفَصْلَ', 'فَصْلًا', 'pintu kelas terbuka', 'the classroom door is open', 'مِفْتَاحُ السَّيَّارَةِ عَلَى الطَّاوِلَةِ.', 'Mudhof ilaih selalu berstatus majrur (kasrah).', 2, 'grammar', 'APT B1'],
  ['لَمْ ( ＿＿ ) الطَّالِبُ عَنِ الدَّرْسِ', 'jazm', 'Setelah huruf نفي "لَمْ", fi’il mudhori’ menjadi majzum (sukun):', 'يَغِبْ', 'يَغِيبُ', 'يَغِيبَ', 'غَابَ', 'tidak absen dari pelajaran', 'did not miss the lesson', 'لَمْ يَحْضُرْ الْمُوَظَّفُ امْسِ.', 'لَمْ membalik makna mudhori’ ke lampau dengan akhiran sukun.', 2, 'grammar', 'APT B1'],
  ['الْمُطَالَعَةُ تُوَسِّعُ مَدَارِكَ الإِنْسَانِ', 'reading B1', 'Apa makna kosakata utama الْمُطَالَعَةُ?', 'Kegiatan membaca / menelaah bacaan', 'Berlari di stadion', 'Berbelanja di pasar malam', 'Tidur larut malam', 'membaca / literasi', 'reading / extensive study', 'تُشَجِّعُ الْمَدْرَسَةُ عَلَى الْمُطَالَعَةِ الْيَوْمِيَّةِ.', 'Sering keluar pada soal pemahaman teks APT B1.', 2, 'reading', 'APT B1'],
  ['إِنَّ الْعِلْمَ ( ＿＿ )', 'inna wa akhwātuha', 'Huruf تَوْكِيد "إِنَّ" menashabkan isim (الْعِلْمَ) dan merafa’kan khabar:', 'نُورٌ', 'نُورٍ', 'نُورًا', 'نُورِ', 'sesungguhnya ilmu adalah cahaya', 'indeed knowledge is light', 'إِنَّ اللَّهَ غَفُورٌ رَحِيمٌ.', 'إِنَّ: isim fathah, khabar dhommah.', 2, 'grammar', 'APT B1'],
  ['الْأَبْحَاثُ الْعِلْمِيَّةُ', 'jamak taksir', 'Apa arti frasa jamak standar APT B2 ini?', 'Penelitian-penelitian ilmiah', 'Peta jalan tol kota', 'Peraturan lalu lintas baru', 'Jadwal keberangkatan kapal', 'riset ilmiah', 'scientific research studies', 'تُسَاهِمُ الْأَبْحَاثُ الْعِلْمِيَّةُ فِي تَقَدُّمِ الطِّبِّ.', 'بَحْث -> jamak أَبْحَاث.', 3, 'vocab', 'APT B2'],
  ['كَانَ الْجَوُّ ( ＿＿ ) فِي الصَّبَاحِ', 'kāna wa akhwātuha', '"كَانَ" merafa’kan isim dan menashabkan khabar (fathah tanwīn):', 'بَارِدًا', 'بَارِدٌ', 'بَارِدٍ', 'بَرْدُ', 'cuaca dingin pada pagi hari', 'weather was cold in the morning', 'كَانَ الِامْتِحَانُ سَهْلًا.', 'Khabar كَانَ berharakat manshub (بَارِدًا).', 2, 'grammar', 'APT B1'],
  ['التَّعَاوُنُ بَيْنَ أَفْرَادِ الْفَرِيقِ يُؤَدِّي إِلَى النَّجَاحِ', 'reading B2', 'Kesimpulan kalimat ini adalah:', 'Kerja sama tim membawa kepada kesuksesan', 'Setiap orang harus bekerja sendirian', 'Kesuksesan tidak memerlukan kerja tim', 'Anggota tim sering berselisih paham', 'kolaborasi tim menuju sukses', 'teamwork leads to success', 'بِالتَّعَاوُنِ يَتَحَقَّقُ الإِنْجَازُ الْكَبِيرُ.', 'التَّعَاوُنُ = gotong royong / kolaborasi.', 2, 'reading', 'APT B2'],
  ['مَتَى يَبْدَأُ الِاجْتِمَاعُ؟', 'question word', 'Arti kata tanya مَتَى dalam percakapan kerja:', 'Kapan rapat dimulai?', 'Di mana rapat dimulai?', 'Siapa pemimpin rapat?', 'Mengapa rapat ditunda?', 'kapan', 'when does the meeting start?', 'مَتَى مَوْعِدُ السَّفَرِ؟', 'مَتَى = kapan; أَيْنَ = di mana; مَنْ = siapa.', 1, 'vocab', 'APT A1'],
  ['لَنْ ( ＿＿ ) الْمُجْتَهِدُ عَنْ هَدَفِهِ', 'naṣb', 'Setelah "لَنْ" (tidak akan pernah), fi’il mudhori’ berakhir fathah (manshub):', 'يَتَرَاجَعَ', 'يَتَرَاجَعُ', 'يَتَرَاجَعْ', 'تَرَاجَعَ', 'orang tekun tidak akan mundur', 'hardworker will never step back', 'لَنْ أَسْتَسْلِمَ لِلصُّعُوبَاتِ.', 'لَنْ + مضارع منصوب.', 3, 'grammar', 'APT B2'],
  ['الِاسْتِدَامَةُ الْبِيئِيَّةُ', 'vocab C1', 'Padanan istilah modern yang muncul dalam teks akademik APT C1:', 'Keberlanjutan lingkungan hidup', 'Kebisingan mesin pabrik', 'Kekurangan air hujan', 'Perluasan jalan raya', 'keberlanjutan lingkungan', 'environmental sustainability', 'تَهْتَمُّ الدُّوَلُ بِالتَّنْمِيَةِ وَالِاسْتِدَامَةِ.', 'استدامة = sustainability.', 4, 'vocab', 'APT C1'],
  ['بِالْإِضَافَةِ إِلَى ذَلِكَ', 'connective', 'Fungsi ungkapan transisi teks berita/esai Arab ini:', 'Di samping itu / Selain itu', 'Bertentangan dengan hal itu', 'Sebagai akibat akhir saja', 'Sebelum kejadian itu berlangsung', 'selain itu', 'in addition to that', 'بِالْإِضَافَةِ إِلَى ذَلِكَ، يَجِبُ تَطْوِيرُ الْمَهَارَاتِ.', 'Penghubung argumen penting untuk APT B2–C1.', 4, 'reading', 'APT C1'],
  ['طَالِبَانِ مُجْتَهِدَانِ', 'mutsanna', 'Akhiran ـَانِ pada dua kata tersebut menunjukkan jumlah:', 'Dua orang (bentuk mutsanna / dual)', 'Satu orang tunggal', 'Lebih dari sepuluh orang', 'Benda tak hidup jamak', 'dua pelajar tekun', 'two diligent students', 'قَرَأْتُ كِتَابَيْنِ هَذَا الشَّهْرَ.', 'Bahasa Arab memiliki bentuk khusus untuk jumlah 2 (المثنى).', 2, 'grammar', 'APT A2'],
  ['الْمُحَافَظَةُ عَلَى الصِّحَّةِ', 'reading A2', 'Arti frasa sehari-hari ini:', 'Menjaga kesehatan', 'Membeli pakaian baru', 'Menulis surat izin', 'Membersihkan halaman', 'menjaga kesehatan', 'maintaining health', 'الرِّيَاضَةُ ضَرُورِيَّةٌ لِلْمُحَافَظَةِ عَلَى الصِّحَّةِ.', 'حَافَظَ عَلَى = memelihara/menjaga.', 2, 'vocab', 'APT A2'],
  ['نَعَمْ، أَتَكَلَّمُ قَلِيلًا', 'dialog A1', 'Kapan jawaban ini digunakan?', 'Saat ditanya apakah bisa berbicara suatu bahasa sedikit-sedikit', 'Saat memesan kamar hotel', 'Saat menanyakan harga tiket', 'Saat menolak tawaran makan', 'ya, saya bicara sedikit', 'yes, I speak a little', 'هَلْ تَتَكَلَّمُ الْعَرَبِيَّةَ؟ — نَعَمْ، قَلِيلًا.', 'Frasa pemula yang sangat praktis.', 1, 'vocab', 'APT A1'],
  ['"رَغْمَ التَّحَدِّيَاتِ، حَقَّقَ الْفَرِيقُ إِنْجَازًا عَظِيمًا"', 'reading C1', 'Inti kalimat C1 ini adalah:', 'Meskipun ada tantangan, tim meraih pencapaian besar', 'Karena tantangan berat, tim menyerah', 'Tim tidak menghadapi rintangan apa pun', 'Pencapaian itu terjadi tanpa usaha tim', 'walau ada tantangan, tim meraih prestasi', 'despite challenges, achieved greatness', 'نَجَحَ الْمَشْرُوعُ رَغْمَ التَّحَدِّيَاتِ الْمَالِيَّةِ.', 'رَغْمَ = meskipun/terlepas dari.', 4, 'reading', 'APT C1'],
  ['الصَّبْرُ مِفْتَاحُ الْفَرَجِ', 'hikmah C2', 'Makna pepatah klasik Arab yang sangat dikenal penutur asli:', 'Kesabaran adalah kunci jalan keluar / kelapangan', 'Pintu perpustakaan terbuka pagi hari', 'Perjalanan jauh memerlukan peta baru', 'Bekerja keras tanpa beristirahat', 'kesabaran kunci keberhasilan', 'patience is the key to relief', 'تَذَكَّرْ دَائِمًا أَنَّ الصَّبْرَ مِفْتَاحُ الْفَرَجِ.', 'Pepatah Arab fusha tingkat tinggi (Native Level).', 5, 'vocab', 'APT Native'],
  ['وَضَعَ النُّقَاطَ عَلَى الْحُرُوفِ', 'idiom C2', 'Arti ungkapan idiomatis penutur asli "meletakkan titik di atas huruf":', 'Menjelaskan sesuatu secara tegas, tuntas, dan terang benderang', 'Menulis huruf Arab tanpa tanda baca sama sekali', 'Menutup berkas rapat sebelum waktunya', 'Membaca naskah puisi klasik dengan cepat', 'menjelaskan sejelas-jelasnya', 'clarify things down to the last detail', 'جَاءَ التَّقْرِيرُ لِيَضَعَ النُّقَاطَ عَلَى الْحُرُوفِ.', 'Idiom sastra & jurnalistik Arab modern.', 5, 'reading', 'APT Native'],
];

const FR_ROWS: RawRow[] = [
  ['Bonjour ! Comment allez-vous ?', 'DELF A1', 'Réponse polie standard à cette question:', 'Je vais très bien, merci !', 'J’ai vingt-deux ans.', 'Le train arrive à midi.', 'Il fait beau aujourd’hui.', 'Saya sangat baik, terima kasih!', 'I am very well, thank you!', 'Bonjour Madame, je vais bien, merci et vous ?', 'Formule de politesse essentielle (DELF A1).', 1, 'vocab', 'DELF A1'],
  ['J’habite ( ＿＿ ) Paris, ( ＿＿ ) France.', 'Prépositions', 'Préposition pour une ville vs un pays féminin:', 'à ... en ...', 'en ... au ...', 'au ... à ...', 'de ... dans ...', 'tinggal di Paris, di Prancis', 'live in Paris, in France', 'Elle travaille à Lyon, en France.', 'Kota memakai "à"; negara feminin (la France) memakai "en".', 1, 'grammar', 'DELF A1'],
  ['Vous ( ＿＿ ) français et anglais ?', 'Verbe parler', 'Conjugaison correcte du verbe "parler" avec "vous":', 'parlez', 'parlons', 'parles', 'parlent', 'Anda berbicara bahasa Prancis', 'do you speak French', 'Nous parlons japonais en classe.', 'Akhiran konjugasi "-ez" berpasangan dengan subjek "vous".', 1, 'grammar', 'DELF A1'],
  ['Il boit ( ＿＿ ) café le matin.', 'Article partitif', 'Article partitif devant le nom masculin "café":', 'du', 'de la', 'des', 'de l’', 'minum kopi di pagi hari', 'drinks coffee', 'Elle prend de la confiture et du pain.', 'de + le = du (jumlah tak tentu maskulin).', 1, 'grammar', 'DELF A1'],
  ['É / È / Ç : Garçon', 'Orthographe', 'Quel rôle joue la cédille (ç) dans "français / garçon"?', 'Elle adoucit le "c" en son [s] devant a/o/u', 'Elle rend la voyelle silencieuse', 'Elle double toujours la consonne', 'Elle indique toujours le pluriel', 'membuat huruf c berbunyi [s]', 'softens "c" to [s] sound', 'Ça va très bien, merci !', 'Tanpa ç, c di depan a/o/u berbunyi [k].', 1, 'script', 'DELF A1'],
  ['Hier, nous ( ＿＿ ) au cinéma.', 'Passé composé', 'Passé composé du verbe "aller" (auxiliaire être + accord):', 'sommes allés', 'avons allé', 'sommes allé', 'allions', 'kemarin kami pergi ke bioskop', 'yesterday we went', 'Marie est allée à la gare.', 'Kata kerja gerak seperti aller memakai "être" dan sesuai gender/jamak.', 2, 'grammar', 'DELF A2'],
  ['Quand j’étais petit, je ( ＿＿ ) souvent du vélo.', 'Imparfait', 'Habitude dans le passé (Imparfait de "faire"):', 'faisais', 'ai fait', 'ferai', 'fais', 'waktu kecil saya sering bersepeda', 'used to ride a bike', 'Autrefois, nous habitions à la campagne.', 'Kebiasaan masa lalu memakai Imparfait (-ais).', 2, 'grammar', 'DELF A2'],
  ['La réunion a lieu ( ＿＿ ) 9 heures ( ＿＿ ) salle B.', 'DELF A2', 'Indiquer l’heure et le lieu:', 'à ... en', 'dans ... sur', 'chez ... par', 'depuis ... pour', 'rapat berlangsung pukul 9 di ruang B', 'meeting at 9 in room B', 'Le cours commence à 8h30.', '"à" menunjukkan jam tepat.', 1, 'vocab', 'DELF A2'],
  ['Il faut que tu ( ＿＿ ) plus souvent.', 'Subjonctif B1', 'Après "Il faut que", on utilise le subjonctif présent (venir/étudier):', 'étudies', 'étudieras', 'étudiais', 'étudier', 'kamu harus belajar lebih sering', 'you must study more often', 'Il faut que nous soyons ponctuels.', 'Il faut que + subjonctif menyatakan keharusan.', 2, 'grammar', 'DELF B1'],
  ['Tu vas à la bibliothèque ? — Oui, ( ＿＿ ) vais.', 'Pronom Y', 'Remplacer un lieu introduit par "à" (à la bibliothèque):', 'j’y', 'j’en', 'je le', 'je lui', 'ya, saya pergi ke sana', 'yes, I am going there', 'J’y travaille depuis trois ans.', '"y" menggantikan keterangan tempat ("di/ke sana").', 2, 'grammar', 'DELF B1'],
  ['Voulez-vous du thé ? — Oui, ( ＿＿ ) veux bien un peu.', 'Pronom EN', 'Remplacer un nom introduit par "du / de la / un peu de":', 'j’en', 'j’y', 'je le', 'je me', 'ya, saya mau sedikit', 'yes, I would like some', 'Des pommes ? J’en ai acheté trois.', '"en" menggantikan objek berartikel partitif atau jumlah.', 2, 'grammar', 'DELF B1'],
  ['Le développement durable', 'DELF B2', 'Que signifie cette expression fréquente au DELF B2?', 'Pembangunan berkelanjutan', 'Pengurangan gaji karyawan', 'Perjalanan dinas mendadak', 'Peningkatan biaya sewa', 'pembangunan berkelanjutan', 'sustainable development', 'Le recyclage favorise le développement durable.', 'Topik wajib teks argumentatif DELF B2.', 2, 'vocab', 'DELF B2'],
  ['( ＿＿ ) il pleuve, nous sortirons faire une promenade.', 'Concession B2', 'Connecteur suivi du subjonctif signifiant "Walaupun hujan":', 'Bien qu’', 'Parce qu’', 'Pendant qu’', 'Afin qu’', 'meskipun hujan turun', 'although it rains', 'Bien qu’il soit fatigué, il continue son projet.', 'Bien que + subjonctif = meskipun.', 3, 'grammar', 'DELF B2'],
  ['L’entretien d’embauche', 'Travail', 'Étape clé pour obtenir un nouveau poste:', 'Wawancara kerja', 'Liburan musim panas', 'Jadwal kereta cepat', 'Nota belanja toko', 'wawancara kerja', 'job interview', 'Préparez bien vos réponses avant l’entretien d’embauche.', 'Istilah dunia kerja utama di ujian DELF Pro.', 2, 'vocab', 'DELF B1'],
  ['Si j’avais su, je ( ＿＿ ) venu plus tôt.', 'Conditionnel passé', 'Hypothèse non réalisée dans le passé (DALF C1 / B2):', 'serais', 'suis', 'serai', 'fus', 'andai saya tahu, saya pasti datang lebih awal', 'I would have come earlier', 'Si nous avions réservé, nous aurions eu de meilleures places.', 'Si + plus-que-parfait -> conditionnel passé.', 3, 'grammar', 'DELF B2'],
  ['Néanmoins / Cependant', 'Connecteur C1', 'Fonction logique dans une synthèse DALF C1:', 'Memperkenalkan kontras / sanggahan halus ("namun")', 'Menyatakan urutan pertama ("pertama-tama")', 'Memberikan contoh konkret ("misalnya")', 'Menutup surat pribadi', 'namun demikian', 'nevertheless / however', 'Ce plan est coûteux ; néanmoins, il reste indispensable.', 'Penghubung argumen esensial DALF C1.', 3, 'reading', 'DALF C1'],
  ['Reporter une réunion', 'Lexique B1', 'Synonyme de "décaler à une date ultérieure":', 'Ajourner / Différer', 'Annuler définitivement', 'Accélérer', 'Raccourcir', 'menunda rapat', 'postpone a meeting', 'La direction a décidé de reporter la conférence.', 'reporter (menunda) ≠ rapporter (melaporkan/membawa kembali).', 2, 'vocab', 'DELF B2'],
  ['Le film ( ＿＿ ) j’ai vu hier était magnifique.', 'Relatif', 'Pronom relatif remplaçant un complément d’objet direct ("yang"): ', 'que', 'qui', 'dont', 'où', 'film yang saya tonton kemarin', 'the movie that I watched', 'Le livre que tu lis est passionnant.', '"que" untuk COD (objek langsung); "qui" untuk subjek.', 2, 'grammar', 'DELF A2'],
  ['La personne ( ＿＿ ) je te parle est très compétente.', 'Relatif DONT', 'Remplace "de" + nom (parler de quelqu’un):', 'dont', 'où', 'que', 'qui', 'orang yang sedang saya bicarakan', 'the person of whom I speak', 'Voici le projet dont je suis fier.', '"dont" menggantikan de + objek.', 3, 'grammar', 'DELF B2'],
  ['En revanche', 'Argumentation', 'Utilité dans un essai DELF B2:', 'Membandingkan dua sisi berlawanan ("sebaliknya")', 'Menambahkan syarat hukum', 'Menunjukkan waktu lampau', 'Menyatakan lokasi geografis', 'sebaliknya / di sisi lain', 'on the other hand', 'L’hiver est froid ici ; en revanche, l’été est doux.', 'Alternatif elegan pengganti "mais".', 3, 'reading', 'DELF B2'],
  ['S’adapter à un nouvel environnement', 'Réflexif', 'Meaning:', 'Beradaptasi dengan lingkungan baru', 'Membeli peralatan baru', 'Menutup kantor lama', 'Menolak tawaran kerja', 'beradaptasi', 'adapt to a new environment', 'Elle s’est vite adaptée à sa nouvelle équipe.', 's’adapter à + nom.', 2, 'vocab', 'DELF B1'],
  ['"Il convient de souligner l’importance de la prévention."', 'DALF C1', 'Reformulation juste de cette phrase soutenue:', 'Penting untuk menekankan nilai pencegahan', 'Pencegahan tidak perlu dipedulikan lagi', 'Biaya pengobatan lebih murah dari pencegahan', 'Rapat pencegahan dibatalkan oleh direksi', 'penting menegaskan pencegahan', 'must emphasize prevention', 'Il convient de vérifier chaque dossier attentivement.', 'Il convient de = adalah penting/patut untuk.', 4, 'reading', 'DALF C1'],
  ['Je suis désolé(e), je suis en retard.', 'A1 Politesse', 'Quand utilise-t-on cette phrase?', 'Saat datang terlambat', 'Saat memesan kopi panas', 'Saat memperkenalkan teman', 'Saat berpamitan sebelum tidur', 'maaf saya terlambat', 'sorry I am late', 'Excusez-moi, je suis en retard à cause du trafic.', 'Ungkapan sopan wajib tingkat dasar.', 1, 'vocab', 'DELF A1'],
  ['L’essor du numérique', 'C1 Lexique', 'Que signifie "l’essor"?', 'Kemajuan pesat / kebangkitan', 'Penurunan drastis', 'Kerusakan permanen', 'Penghentian produksi', 'pertumbuhan pesat digital', 'the rapid rise of digital tech', 'L’essor du télétravail transforme les villes.', 'Kosakata umum pada teks DALF C1.', 4, 'vocab', 'DALF C1'],
  ['Mettre les pieds dans le plat', 'Idiom C2', 'Sens figuré de cette expression idiomatique française:', 'Mengungkit hal canggung/sensitif secara blak-blakan', 'Memasak makan malam di dapur restoran', 'Membeli sepatu baru sebelum perjalanan', 'Menunda rapat hingga akhir pekan', 'membahas topik sensitif tanpa sengaja', 'put one’s foot in it / bring up awkward topic', 'En parlant du budget devant le client, il a mis les pieds dans le plat.', 'Idiom alami penutur asli Prancis level C2.', 5, 'vocab', 'DALF Native'],
  ['Faute de ( ＿＿ ), le projet sera suspendu.', 'DALF C2', 'Locution prépositive soutenue "Faute de..." (kurangnya dana/sarana):', 'financement suffisant', 'financièrement', 'financer', 'financières', 'karena kurangnya pendanaan yang cukup', 'for lack of sufficient funding', 'Faute de temps, nous remettons cette étude à demain.', 'Faute de + substantif tanpa artikel.', 5, 'grammar', 'DALF C2'],
];

export const MULTILANG_BANKS: Record<Exclude<StudyLanguage, 'ja'>, MultiLangExamItem[]> = {
  ko: hydrate('ko', KO_ROWS),
  zh: hydrate('zh', ZH_ROWS),
  en: hydrate('en', EN_ROWS),
  id: hydrate('id', ID_ROWS),
  de: hydrate('de', DE_ROWS),
  nl: hydrate('nl', NL_ROWS),
  ar: hydrate('ar', AR_ROWS),
  fr: hydrate('fr', FR_ROWS),
};

const loadedExternalPacks = new Set<string>();

export async function loadStudyLanguagePack(code: StudyLanguage): Promise<void> {
  if (code === 'ja' || loadedExternalPacks.has(code) || typeof fetch !== 'function') return;
  loadedExternalPacks.add(code);
  try {
    const res = await fetch(`data/lang_${code}.json`);
    if (!res.ok) return;
    const extra = (await res.json()) as MultiLangExamItem[];
    if (!Array.isArray(extra)) return;
    const bank = MULTILANG_BANKS[code];
    const seenIds = new Set(bank.map(x => x.id));
    for (const item of extra) {
      if (item && item.id && item.prompt && item.answer && Array.isArray(item.distractors) && item.distractors.length >= 3 && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        bank.push(item);
      }
    }
  } catch {
    loadedExternalPacks.delete(code);
  }
}
