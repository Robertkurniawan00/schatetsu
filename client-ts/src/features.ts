// ============================================================================
// SCHATETSU — Modular Feature Pack (SSW Roleplay, Radical Builder, Zukan)
// ============================================================================

import { AppLanguage, CharacterData, ELEMENT_COLORS, ElementType } from './types';
import { getCharacterPortraitUrl } from './portraits';
import { normalizeLanguage } from './i18n';
import type { StudyLanguage } from './multilang_bank';

interface SSWDialogueOption {
  label: string;
  jp: string;
  romaji: string;
  keigoDelta: number;
  feedback: string;
  replySpeakerB: { jp: string; romaji: string; id: string };
}

interface SSWScenarioStep {
  speaker: 'A' | 'B';
  speakerName: string;
  jp: string;
  romaji: string;
  id: string;
  options: SSWDialogueOption[];
}

interface SSWScenario {
  id: string;
  title: string;
  titleJp: string;
  badge: string;
  setting: string;
  steps: SSWScenarioStep[];
}

interface RadicalPuzzle {
  kanji: string;
  radicals: [string, string];
  meaningId: string;
  reading: string;
  distractors: string[];
}

export const SSW_SCENARIOS: SSWScenario[] = [
  {
    id: 'konbini',
    title: 'Kasir Konbini (Tokutei Ginou Ritel)',
    titleJp: 'コンビニ接客',
    badge: '🛒 KONBINI',
    setting: 'Toko serba ada Tokyo • Pelanggan membawa bento & minuman',
    steps: [
      {
        speaker: 'B',
        speakerName: 'Pelanggan (お客さま)',
        jp: 'すみません、このお弁当を温めてもらえますか？',
        romaji: 'Sumimasen, kono obentou o atatamete moraemasu ka?',
        id: 'Permisi, bisakah bento ini dihangatkan?',
        options: [
          {
            label: 'Sopan Standar (Keigo Kasir)',
            jp: 'はい、かしこまりました。少々お待ちくださいませ。',
            romaji: 'Hai, kashikomarimashita. Shoushou omachi kudasaimase.',
            keigoDelta: 15,
            feedback: 'Sangat sopan! かしこまりました (Baik, mengerti) adalah keigo standar ritel Jepang.',
            replySpeakerB: { jp: 'ありがとうございます。お願いします。', romaji: 'Arigatou gozaimasu. Onegaishimasu.', id: 'Terima kasih, tolong ya.' },
          },
          {
            label: 'Netral Sopan',
            jp: 'はい、分かりました。ちょっと待ってください。',
            romaji: 'Hai, wakarimashita. Chotto matte kudasai.',
            keigoDelta: 5,
            feedback: 'Cukup sopan, tapi di konbini sebaiknya ganti 「ちょっと待って」 menjadi 「少々お待ちください」.',
            replySpeakerB: { jp: 'あ、はい。', romaji: 'A, hai.', id: 'Oh, iya.' },
          },
          {
            label: 'Terlalu Kasual',
            jp: 'いいよ、ちょっと待ってね！',
            romaji: 'Ii yo, chotto matte ne!',
            keigoDelta: -20,
            feedback: 'Hati-hati! Ungkapan kasual 「いいよ / 待ってね」 hanya untuk teman, bukan pelanggan.',
            replySpeakerB: { jp: 'えっ…はい。', romaji: 'E... hai.', id: 'Eh... baiklah.' },
          },
        ],
      },
      {
        speaker: 'B',
        speakerName: 'Pelanggan (お客さま)',
        jp: 'あと、レジ袋は一枚お願いします。',
        romaji: 'Ato, rejibukuro wa ichimai onegaishimasu.',
        id: 'Lalu, saya minta satu kantong plastik.',
        options: [
          {
            label: 'Keigo Konfirmasi',
            jp: 'かしこまりました。レジ袋一枚ですね。お箸はお付けしますか？',
            romaji: 'Kashikomarimashita. Rejibukuro ichimai desu ne. Ohashi wa otsuke shimasu ka?',
            keigoDelta: 15,
            feedback: 'Luar biasa! Mengonfirmasi ulang jumlah kantong + menanyakan sumpit (お箸) adalah SOP emas SSW.',
            replySpeakerB: { jp: 'はい、一膳お願いします。助かります！', romaji: 'Hai, ichizen onegaishimasu. Tasukarimasu!', id: 'Ya, satu pasang ya. Sangat membantu!' },
          },
          {
            label: 'Singkat Sopan',
            jp: 'はい、どうぞ。5円になります。',
            romaji: 'Hai, douzo. Go-en ni narimasu.',
            keigoDelta: 5,
            feedback: 'Sudah baik, tapi lebih mantap jika menanyakan apakah perlu sumpit (お箸).',
            replySpeakerB: { jp: 'どうも。', romaji: 'Doumo.', id: 'Terima kasih.' },
          },
          {
            label: 'Kasual',
            jp: 'はい、袋ね。はいどうぞ。',
            romaji: 'Hai, fukuro ne. Hai douzo.',
            keigoDelta: -18,
            feedback: 'Akhiran 「〜ね」 terdengar terlalu akrab kepada tamu di kasir.',
            replySpeakerB: { jp: 'うーん、どうも。', romaji: 'Uun, doumo.', id: 'Hmm, makasih.' },
          },
        ],
      },
      {
        speaker: 'A',
        speakerName: 'Atasan Shift (店長)',
        jp: 'お疲れ様！レジ締めを終わったら、品出しを手伝ってくれる？',
        romaji: 'Otsukaresama! Reji-jime o owattara, shinadashi o tetsudatte kureru?',
        id: 'Kerja bagus! Setelah tutup kasir selesai, bisa bantu isi stok rak?',
        options: [
          {
            label: 'Keigo Kerja Tim',
            jp: 'はい、承知いたしました！すぐに取り掛かります。',
            romaji: 'Hai, shouchi itashimashita! Sugu ni torikakarimasu.',
            keigoDelta: 15,
            feedback: 'Tepat sekali! 「承知いたしました」 adalah bentuk sopan terbaik saat merespons instruksi atasan.',
            replySpeakerB: { jp: '頼もしいね！よろしくお願いします。', romaji: 'Tanomoshii ne! Yoroshiku onegaishimasu.', id: 'Bisa diandalkan! Mohon bantuannya.' },
          },
          {
            label: 'Sopan Sederhana',
            jp: 'はい、分かりました。あとでやります。',
            romaji: 'Hai, wakarimashita. Ato de yarimasu.',
            keigoDelta: 5,
            feedback: 'Cukup baik, meski 「承知しました」 lebih profesional di tempat kerja Jepang.',
            replySpeakerB: { jp: 'うん、よろしく。', romaji: 'Un, yoroshiku.', id: 'Ya, tolong ya.' },
          },
          {
            label: 'Kurang Tepat',
            jp: '了解！ちょっと休んでからでもいい？',
            romaji: 'Ryoukai! Chotto yasunde kara demo ii?',
            keigoDelta: -15,
            feedback: '「了解 (Ryoukai)」 terlalu kasual untuk atasan; gunakan 「承知しました」.',
            replySpeakerB: { jp: '先に終わらせようか。', romaji: 'Saki ni owaraseyou ka.', id: 'Selesaikan dulu ya.' },
          },
        ],
      },
    ],
  },
  {
    id: 'eki',
    title: 'Stasiun Kereta (Bertanya Arah)',
    titleJp: '駅での会話',
    badge: '🚆 STASIUN',
    setting: 'Stasiun Shinjuku • Mencari peron kereta cepat menuju tempat magang',
    steps: [
      {
        speaker: 'A',
        speakerName: 'Petugas Stasiun (駅員)',
        jp: 'いらっしゃいませ。どちらへ行かれますか？',
        romaji: 'Irasshaimase. Dochira e ikaremasu ka?',
        id: 'Selamat datang. Anda hendak pergi ke mana?',
        options: [
          {
            label: 'Sopan & Jelas (〜たいのですが)',
            jp: 'すみません、横浜駅へ行きたいのですが、何番線ですか？',
            romaji: 'Sumimasen, Yokohama-eki e ikitai no desu ga, nanbansen desu ka?',
            keigoDelta: 15,
            feedback: 'Natural & sopan! Akhiran 「〜のですが」 adalah kunci bertanya dengan halus di Jepang.',
            replySpeakerB: { jp: '横浜ですね。3番線ホームから5分後に出発しますよ。', romaji: 'Yokohama desu ne. Sanbansen hoomu kara gofun-go ni shuppatsu shimasu yo.', id: 'Yokohama ya. Berangkat dari peron 3 dalam 5 menit.' },
          },
          {
            label: 'Standar',
            jp: '横浜駅は何番線ですか？',
            romaji: 'Yokohama-eki wa nanbansen desu ka?',
            keigoDelta: 6,
            feedback: 'Jelas dan dapat dimengerti, tambah 「すみません、〜のですが」 agar lebih halus.',
            replySpeakerB: { jp: '3番線ですよ。', romaji: 'Sanbansen desu yo.', id: 'Peron nomor 3 ya.' },
          },
          {
            label: 'Terlalu Singkat',
            jp: '横浜、どこ？',
            romaji: 'Yokohama, doko?',
            keigoDelta: -18,
            feedback: 'Terlalu kasar terhadap petugas stasiun.',
            replySpeakerB: { jp: 'あちらの3番線です。', romaji: 'Achira no sanbansen desu.', id: 'Di peron 3 sebelah sana.' },
          },
        ],
      },
      {
        speaker: 'B',
        speakerName: 'Petugas Stasiun (駅員)',
        jp: 'ICカードはお持ちですか？残高が足りないと改札を通れませんよ。',
        romaji: 'IC kaado wa omochi desu ka? Zandaka ga tarinai to kaisatsu o tooremasen yo.',
        id: 'Apakah membawa kartu IC? Jika saldonya kurang tidak bisa lewat gerbang tiket.',
        options: [
          {
            label: 'Sopan & Teliti',
            jp: 'はい、持っています。念のためここでチャージしてもいいですか？',
            romaji: 'Hai, motte imasu. Nen no tame koko de chaaji shitemo ii desu ka?',
            keigoDelta: 15,
            feedback: 'Mantap! 「念のため」 (untuk berjaga-jaga) menunjukkan kesigapan budaya kerja Jepang.',
            replySpeakerB: { jp: 'もちろんです。右側の券売機をご利用ください。', romaji: 'Mochiron desu. Migigawa no kenbaiki o goriyou kudasai.', id: 'Tentu. Silakan gunakan mesin tiket di sebelah kanan.' },
          },
          {
            label: 'Biasa Saja',
            jp: 'はい、大丈夫です。',
            romaji: 'Hai, daijoubu desu.',
            keigoDelta: 5,
            feedback: 'Aman, namun mengucap terima kasih (ありがとうございます) akan terasa lebih ramah.',
            replySpeakerB: { jp: 'お気をつけて！', romaji: 'Oki o tsukete!', id: 'Hati-hati di jalan!' },
          },
          {
            label: 'Kasual',
            jp: 'あ、あるよ。大丈夫っしょ。',
            romaji: 'A, aru yo. Daijoubu ssho.',
            keigoDelta: -15,
            feedback: 'Hindari slang 「〜っしょ」 ketika berbicara dengan staf publik.',
            replySpeakerB: { jp: 'はい、お気をつけて。', romaji: 'Hai, oki o tsukete.', id: 'Ya, hati-hati.' },
          },
        ],
      },
    ],
  },
  {
    id: 'mensetsu',
    title: 'Wawancara Kerja SSW (面接)',
    titleJp: '特定技能 面接',
    badge: '💼 WAWANCARA',
    setting: 'Ruang Wawancara Perusahaan Manufaktur Tokyo',
    steps: [
      {
        speaker: 'B',
        speakerName: 'Pewawancara (面接官)',
        jp: '本日はお越しいただきありがとうございます。まず自己紹介をお願いします。',
        romaji: 'Honjitsu wa okoshi itadaki arigatou gozaimasu. Mazu jikoshoukai o onegaishimasu.',
        id: 'Terima kasih sudah hadir hari ini. Pertama, silakan perkenalkan diri Anda.',
        options: [
          {
            label: 'Keigo Profesional Lengkap',
            jp: '失礼いたします。インドネシアから参りました。日本語と安全作業を一生懸命頑張ります！',
            romaji: 'Shitsurei itashimasu. Indoneshia kara mairimashita. Nihongo to anzen sagyou o isshoukenmei ganbarimasu!',
            keigoDelta: 18,
            feedback: 'Sempurna! Memakai kata merendah 「参りました」 dan menekankan 笑顔・安全作業 disukai pewawancara SSW!',
            replySpeakerB: { jp: '素晴らしい日本語ですね。ぜひ一緒に働きたいです！', romaji: 'Subarashii nihongo desu ne. Zehi issho ni hatarakitai desu!', id: 'Bahasa Jepang Anda bagus sekali. Kami ingin bekerja bersama Anda!' },
          },
          {
            label: 'Masuk Akal (Desu/Masu)',
            jp: 'はじめまして。インドネシアから来ました。よろしくお願いします。',
            romaji: 'Hajimemashite. Indoneshia kara kimashita. Yoroshiku onegaishimasu.',
            keigoDelta: 6,
            feedback: 'Sudah baik dan sopan. Untuk wawancara resmi, 「参りました」 menambah nilai poin.',
            replySpeakerB: { jp: 'はい、よろしくお願いします。', romaji: 'Hai, yoroshiku onegaishimasu.', id: 'Baik, senang bekerja sama.' },
          },
          {
            label: 'Terlalu Santai',
            jp: 'こんにちは！ぼくはインドネシア人だよ！',
            romaji: 'Konnichiwa! Boku wa Indoneshia-jin da yo!',
            keigoDelta: -22,
            feedback: 'Wawancara kerja wajib memakai bentuk sopan (Desu/Masu atau Keigo), bukan 「ぼく / だよ」!',
            replySpeakerB: { jp: 'なるほど…敬語をもう少し練習しましょう。', romaji: 'Naruhodo... keigo o mou sukoshi renshuu shimashou.', id: 'Begitu ya... mari berlatih keigo lagi.' },
          },
        ],
      },
      {
        speaker: 'B',
        speakerName: 'Pewawancara (面接官)',
        jp: 'もし工場で分からないことがあったら、どうしますか？',
        romaji: 'Moshi koujou de wakaranai koto ga attara, dou shimasu ka?',
        id: 'Jika ada hal yang tidak dimengerti di pabrik, apa yang akan Anda lakukan?',
        options: [
          {
            label: 'Prinsip Hou-Ren-Sou (報連相)',
            jp: '勝手に行動せず、すぐに先輩や責任者に確認してメモを取ります。',
            romaji: 'Katte ni koudou sezu, sugu ni senpai ya sekininsha ni kakunin shite memo o torimasu.',
            keigoDelta: 18,
            feedback: 'Nilai A+! Konsep melapor & bertanya sebelum bertindak adalah kunci keselamatan kerja pabrik Jepang.',
            replySpeakerB: { jp: '完璧な回答です！合格の予感がしますよ！', romaji: 'Kanpeki na kaitou desu! Goukaku no yokan ga shimasu yo!', id: 'Jawaban sempurna! Sepertinya Anda akan lulus!' },
          },
          {
            label: 'Cukup Baik',
            jp: '先輩に聞いてみます。',
            romaji: 'Senpai ni kiite mimasu.',
            keigoDelta: 7,
            feedback: 'Betul bertanya ke senior, tambah detail mencatat memo (メモを取る) agar makin meyakinkan.',
            replySpeakerB: { jp: 'そうですね、それが大切です。', romaji: 'Sou desu ne, sore ga taisetsu desu.', id: 'Benar, itu penting.' },
          },
          {
            label: 'Berbahaya di Tempat Kerja',
            jp: '自分で適当にやってみます！',
            romaji: 'Jibun de tekitou ni yatte mimasu!',
            keigoDelta: -20,
            feedback: 'Jangan mengira-ngira (適当) saat mengoperasikan mesin! Selalu konfirmasi (確認).',
            replySpeakerB: { jp: '安全のために必ず確認してくださいね。', romaji: 'Anzen no tame ni kanarazu kakunin shite kudasai ne.', id: 'Demi keselamatan, wajib konfirmasi ya.' },
          },
        ],
      },
    ],
  },
];

type RawRoleplayOpt = [string, string, string, number, string, string, string];
type RawRoleplayStep = {
  speakerName: string;
  jp: string;
  romaji: string;
  id: string;
  opts: RawRoleplayOpt[];
};

function makeMultiStepRoleplay(
  id: string,
  title: string,
  badge: string,
  setting: string,
  steps: RawRoleplayStep[],
): SSWScenario {
  return {
    id,
    title,
    titleJp: badge,
    badge,
    setting,
    steps: steps.map(st => ({
      speaker: 'B',
      speakerName: st.speakerName,
      jp: st.jp,
      romaji: st.romaji,
      id: st.id,
      options: st.opts.map(o => ({
        label: o[0],
        jp: o[1],
        romaji: o[2],
        keigoDelta: o[3],
        feedback: o[4],
        replySpeakerB: { jp: o[5], romaji: '', id: o[6] },
      })),
    })),
  };
}

const NON_JA_ROLEPLAY: Record<Exclude<StudyLanguage, 'ja'>, SSWScenario[]> = {
  ko: [
    makeMultiStepRoleplay(
      'ko_office',
      'Kantor & Rapat Seoul (TOPIK)',
      '💬 SEOUL OFFICE',
      'Kantor Teknologi di Gangnam, Seoul',
      [
        {
          speakerName: 'Rekan / Manajer Korea',
          jp: '안녕하세요! 오늘 회의 자료는 다 준비되셨나요?',
          romaji: 'Annyeonghaseyo! Oneul hoeui jaryoneun da junbidoesyeotnayo?',
          id: 'Halo! Apakah materi rapat hari ini sudah siap semua?',
          opts: [
            ['Sopan Formal (-ㅂ니다)', '네, 모두 준비되었습니다. 바로 확인해 드리겠습니다!', 'Ne, modu junbidoeeotseumnida.', 15, 'Tepat! Akhiran -ㅂ니다/-습니다 sangat profesional untuk rapat resmi Korea.', '감사합니다! 정말 꼼꼼하시네요.', 'Terima kasih! Anda teliti sekali.'],
            ['Sopan Halus (-아/어요)', '네, 준비했어요. 잠깐만요.', 'Ne, junbihaesseoyo.', 5, 'Cukup sopan, tambahkan -겠습니다 agar terdengar lebih proaktif.', '네, 알겠습니다.', 'Baik, dimengerti.'],
            ['Terlalu Kasual (Banmal)', '응, 다 했어. 여기 봐!', 'Eung, da haesseo.', -20, 'Jangan memakai Banmal (반말) kepada atasan atau di rapat resmi!', '어… 조금 더 공손하게 말해 주세요.', 'Eh... tolong bicara lebih sopan ya.'],
          ],
        },
        {
          speakerName: 'Rekan / Manajer Korea',
          jp: '혹시 일정이 조금 촉박하면 어떻게 조정할까요?',
          romaji: 'Hoksi iljeongi jogeum chokbakhamyeon eotteoke jojeonghalkkayo?',
          id: 'Kalau jadwalnya agak mepet, bagaimana sebaiknya kita sesuaikan?',
          opts: [
            ['Solutif & Sopan', '우선 핵심 기능부터 먼저 완료한 뒤에 세부 테스트를 진행하면 좋겠습니다.', 'Useon haeksim gineungbuteo meonjeo wallyohandwie...', 15, 'Sangat baik! Struktur "우선... 한 뒤에... 하면 좋겠습니다" rapi dan konstruktif.', '좋은 생각입니다. 그 일정으로 합시다.', 'Ide bagus. Mari ikuti jadwal itu.'],
            ['Netral Singkat', '그냥 내일까지 다 할게요.', 'Geunyang naeilkkaji da halgeyo.', 5, 'Hindari kata "그냥" (asal/begitu saja) saat membahas solusi jadwal.', '무리하지 마시고 공유해 주세요.', 'Jangan memaksakan diri dan beri kabar ya.'],
            ['Menghindar', '몰라요, 시간이 없으면 못 해요.', 'Mollayo, sigani eopseumyeon mot haeyo.', -20, 'Terlalu defensif dan memakai "몰라요" kurang profesional.', '해결 방법을 함께 찾아봅시다.', 'Mari cari jalan keluarnya bersama.'],
          ],
        },
        {
          speakerName: 'Rekan / Manajer Korea',
          jp: '좋아요! 그럼 회의 후에 수정본 공유 부탁드립니다.',
          romaji: 'Joayo! Geureom hoeui hue sujeongbon gongyu butakdeurimnida.',
          id: 'Baik! Kalau begitu mohon bagikan versi revisinya setelah rapat.',
          opts: [
            ['Komitmen Profesional', '네, 알겠습니다. 오후 세 시 전까지 메일로 보내 드리겠습니다!', 'Ne, algesseumnida. Ohu se si jeonkkaji...', 15, 'Luar biasa! Menyebutkan tenggat waktu spesifik ("오후 세 시 전까지") sangat dihargai.', '수고하셨습니다! 이따 봅시다.', 'Terima kasih atas kerja kerasnya! Sampai nanti.'],
            ['Sopan Standar', '네, 이따가 보낼게요.', 'Ne, ittaga bonaelgeyo.', 5, 'Sopan, lebih bagus sebutkan jam & media pengirimannya.', '네, 기다릴게요.', 'Baik, saya tunggu.'],
            ['Kasual', '어, 생각나면 줄게.', 'Eo, saenggangnamyeon julge.', -20, 'Tidak profesional dan menunjukkan kurangnya tanggung jawab.', '업무 약속은 꼭 지켜 주세요.', 'Mohon tepati janji pekerjaan ya.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'ko_clinic',
      'Pelayanan Restoran & Tamu (TOPIK II)',
      '🍽️ HONGDAE',
      'Restoran Populer di Hongdae, Seoul',
      [
        {
          speakerName: 'Pelanggan',
          jp: '저기요, 예약 없이 왔는데 두 명 자리 있나요?',
          romaji: 'Jeogiyo, yeyak eopsi watneunde du myeong jari innayo?',
          id: 'Permisi, kami datang tanpa reservasi, apakah ada meja untuk berdua?',
          opts: [
            ['Ramah Honorifik (-시-)', '어서 오세요! 창가 쪽 자리가 하나 남아 있는데 안내해 드릴까요?', 'Eoseo oseyo! Changga jjok jariga...', 15, 'Sempurna! "어서 오세요" dan "안내해 드릴까요?" memakai bentuk hormat pelanggan.', '네, 거기로 주세요. 감사합니다!', 'Ya, boleh di sana. Terima kasih!'],
            ['Singkat Sopan', '네, 저쪽 자리에 앉으세요.', 'Ne, jeojjok jarie anjeuseyo.', 6, 'Benar, tambah sapaan selamat datang agar lebih hangat.', '네, 알겠어요.', 'Baik, terima kasih.'],
            ['Ketus', '자리 없어요. 그냥 가세요.', 'Jari eopseoyo. Geunyang gaseyo.', -20, 'Kalimat penolakan terlalu kasar untuk standar layanan Korea.', '정말 불친절하시네요.', 'Pelayanannya tidak ramah sekali.'],
          ],
        },
        {
          speakerName: 'Pelanggan',
          jp: '혹시 이 메뉴는 많이 매운 편인가요?',
          romaji: 'Hoksi i menyuneun mani maeun pyeoningayo?',
          id: 'Apakah menu ini termasuk sangat pedas?',
          opts: [
            ['Penjelasan Detail', '조금 매운 편이지만 원하시면 덜 맵게 조절해 드릴 수 있습니다.', 'Jogeum maeun pyeonijiman...', 15, 'Hebat! Memberikan opsi penyesuaian ("덜 맵게 조절해 드릴 수 있습니다") sangat membantu.', '와, 그럼 덜 맵게 해 주세요!', 'Wah, kalau begitu tolong buat tidak terlalu pedas!'],
            ['Singkat', '네, 매워요.', 'Ne, maewoyo.', 5, 'Akurat tetapi kurang memberi alternatif bagi pelanggan.', '음, 다른 걸 고를게요.', 'Hmm, saya pilih menu lain saja.'],
            ['Acuh', '안 먹어 봐서 모르겠는데요.', 'An meogeo bwaseo moreugetneundeyo.', -20, 'Staf restoran harus memahami tingkat kepedasan menu yang disajikan.', '다른 직원분 계신가요?', 'Apakah ada staf lain?'],
          ],
        },
        {
          speakerName: 'Pelanggan',
          jp: '맛있게 잘 먹었습니다! 계산 부탁드려요.',
          romaji: 'Masitge jal meogeotseumnida! Gyesan butakdeuryeoyo.',
          id: 'Makanannya enak sekali! Tolong hitung pembayarannya.',
          opts: [
            ['Penutup Santun', '감사합니다! 카드나 현금 중 편하신 쪽으로 결제 도와드리겠습니다.', 'Gamsahamnida! Kadeuna hyeongeum...', 15, 'Sangat profesional! "편하신 쪽으로" dan "도와드리겠습니다" sangat sopan.', '카드로 할게요. 또 올게요!', 'Pakai kartu ya. Saya akan datang lagi!'],
            ['Cukup Baik', '네, 여기 영수증 있어요.', 'Ne, yeogi yeongsujeung isseoyo.', 6, 'Tambahkan ucapan terima kasih dan penutup ramah.', '고마워요.', 'Terima kasih.'],
            ['Kasar', '카드 빨리 주세요.', 'Kadeu ppalli juseyo.', -20, 'Menyuruh pelanggan "cepat berikan kartu" sangat tidak sopan.', '기분이 좀 상하네요.', 'Jadi kurang nyaman rasanya.'],
          ],
        },
      ],
    ),
  ],
  zh: [
    makeMultiStepRoleplay(
      'zh_office',
      'Diskusi Proyek Shanghai (HSK)',
      '💬 SHANGHAI',
      'Kantor Teknologi di Shanghai',
      [
        {
          speakerName: 'Manajer Proyek (经理)',
          jp: '你好！请问明天的方案我们可以按时完成吗？',
          romaji: 'Nǐ hǎo! Qǐngwèn míngtiān de fāng’àn wǒmen kěyǐ ànshí wánchéng ma?',
          id: 'Halo! Apakah proposal besok bisa kita selesaikan tepat waktu?',
          opts: [
            ['Profesional & Meyakinkan', '没问题，我们已经把核心部分准备好了，保证准时交付！', 'Méi wèntí, wǒmen yǐjīng bǎ héxīn bùfen zhǔnbèi hǎo le.', 15, 'Mantap! Menggunakan konstruksi 把 dan kosakata 准时交付 (serah tepat waktu).', '太好了，辛苦你们了！', 'Bagus sekali, terima kasih atas kerja kerasnya!'],
            ['Standar Netral', '应该可以吧，我再看看。', 'Yīnggāi kěyǐ ba.', 5, 'Terlalu ragu ("应该"); beri kepastian progres lebih jelas.', '好的，有问题及时告诉我。', 'Baik, kabari segera kalau ada kendala.'],
            ['Menolak Kasar', '不知道，你自己做吧。', 'Bù zhīdào, nǐ zìjǐ zuò ba.', -20, 'Tidak sopan di tim kerja Mandarin.', '请注意团队沟通方式。', 'Harap jaga etika komunikasi tim.'],
          ],
        },
        {
          speakerName: 'Manajer Proyek (经理)',
          jp: '客户刚才提出要加一个新功能，你看来得及吗？',
          romaji: 'Kèhù gāngcái tíchū yào jiā yīgè xīn gōngnéng, nǐ kàn láidejí ma?',
          id: 'Klien barusan minta tambah satu fitur baru, menurutmu sempat tidak?',
          opts: [
            ['Analisis Realistis', '我们可以先评估工作量，如果影响不大，今天下班前给您回复。', 'Wǒmen kěyǐ xiān pínggū gōngzuòliàng...', 15, 'Tepat! "评估工作量" (menilai beban kerja) dan janji waktu jelas sangat profesional.', '非常专业，那就麻烦你了！', 'Sangat profesional, saya serahkan ke kamu ya!'],
            ['Langsung Iya Tanpa Cek', '行，没关系。', 'Xíng, méi guānxi.', 5, 'Sebaiknya konfirmasi estimasi risiko sebelum langsung menyanggupi.', '那你注意时间。', 'Kalau begitu perhatikan waktunya ya.'],
            ['Keluhan Kasar', '客户怎么这么烦啊！', 'Kèhù zěnme zhème fán a!', -20, 'Mengeluh secara emosional tentang klien merusak citra tim.', '我们不能这样评价客户。', 'Kita tidak boleh bicara begitu soal klien.'],
          ],
        },
        {
          speakerName: 'Manajer Proyek (经理)',
          jp: '辛苦了！明早九点会议室见，别忘了带测试报告。',
          romaji: 'Xīnkǔ le! Míngzǎo jiǔ diǎn huìyìshì jiàn, bié wàng le dài cèshì bàogào.',
          id: 'Terima kasih kerja kerasnya! Besok jam 9 di ruang rapat, jangan lupa bawa laporan tes.',
          opts: [
            ['Konfirmasi Lengkap', '好的经理，测试报告已经整理好了，明早我提前十分钟到。', 'Hǎo de jīnglǐ, cèshì bàogào yǐjīng zhěnglǐ hǎo le.', 15, 'Hebat! Menunjukkan kesiapan dokumen dan kedisiplinan waktu ("提前十分钟").', '太棒了，明天见！', 'Mantap, sampai jumpa besok!'],
            ['Singkat', '好的，知道了。', 'Hǎo de, zhīdào le.', 6, 'Sopan, lebih baik konfirmasi ulang kesiapan laporannya.', '明天见。', 'Sampai besok.'],
            ['Lupa / Asal', '忘带了再说吧。', 'Wàng dài le zàishuō ba.', -20, 'Tidak bertanggung jawab menjelang rapat penting.', '请务必重视明天的汇报。', 'Harap anggap serius presentasi besok.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'zh_hotel',
      'Check-in Hotel & Wisata Beijing (HSK 4)',
      '🏮 BEIJING',
      'Resepsionis Hotel Bintang 4 di Beijing',
      [
        {
          speakerName: 'Resepsionis (前台)',
          jp: '您好，欢迎光临！请问您有预订房间吗？',
          romaji: 'Nín hǎo, huānyíng guānglín! Qǐngwèn nín yǒu yùdìng fángjiān ma?',
          id: 'Halo, selamat datang! Apakah Anda sudah memesan kamar?',
          opts: [
            ['Sopan & Jelas', '您好！我预订了一间双人房，这是我的护照和订单号。', 'Nín hǎo! Wǒ yùdìng le yī jiān shuāngrénfáng.', 15, 'Bagus! Memakai satuan kata kamar "一间" dan sapaan hormat "您好".', '好的，马上为您办理入住手续。', 'Baik, segera saya proses check-in Anda.'],
            ['Cukup Jelas', '有，我订了房间。', 'Yǒu, wǒ dìng le fángjiān.', 5, 'Benar, siapkan langsung nama atau nomor pesanan agar lebih cepat.', '请出示您的证件。', 'Mohon tunjukkan identitas Anda.'],
            ['Tidak Sabar', '快点儿帮我找一下，我累死了。', 'Kuài diǎnr bāng wǒ zhǎo yīxià.', -20, 'Nada menuntut kurang pantas di layanan resepsionis.', '请您稍等，我们按顺序办理。', 'Mohon tunggu sebentar, kami proses sesuai antrean.'],
          ],
        },
        {
          speakerName: 'Resepsionis (前台)',
          jp: '您的房间在八楼，需要靠近电梯还是安静一点的？',
          romaji: 'Nín de fángjiān zài bā lóu, xūyào kàojìn diàntī háishì ānjìng yīdiǎn de?',
          id: 'Kamar Anda di lantai 8, mau dekat lift atau yang lebih tenang?',
          opts: [
            ['Permintaan Santun', '如果方便的话，麻烦给我安排一间安静一点的房间，谢谢您！', 'Rúguǒ fāngbiàn de huà, máfan gěi wǒ ānpái...', 15, 'Elegan! Frasa "如果方便的话" dan "麻烦" sangat beradab dalam bahasa Mandarin.', '没问题，808号房很安静，请拿好房卡。', 'Siap, kamar 808 sangat tenang, ini kartu kamarnya.'],
            ['Singkat', '安静的吧。', 'Ānjìng de ba.', 5, 'Dimengerti, tambahkan "谢谢" agar lebih ramah.', '好的，给您房卡。', 'Baik, ini kartu kamarnya.'],
            ['Kasar', '随便啦，别吵到我就行。', 'Suíbiàn la, bié chǎo dào wǒ jiù xíng.', -20, 'Terlalu ketus dan kurang menghargai petugas.', '我们会尽力安排。', 'Kami usahakan atur sebaik mungkin.'],
          ],
        },
        {
          speakerName: 'Resepsionis (前台)',
          jp: '早餐时间是早上七点到十点，在二楼餐厅。还有其他需要吗？',
          romaji: 'Zǎocān shíjiān shì zǎoshang qī diǎn dào shí diǎn...',
          id: 'Waktu sarapan jam 7–10 pagi di restoran lantai 2. Ada lagi yang dibutuhkan?',
          opts: [
            ['Tanya Wi-Fi & Ucapan', '请问酒店的无线网络密码是什么？非常感谢您的帮助！', 'Qǐngwèn jiǔdiàn de wúxiàn wǎngluò mìmǎ shì shénme?', 15, 'Tepat! "无线网络" / Wi-Fi + ungkapan terima kasih yang tulus.', '密码写在房卡套上，祝您入住愉快！', 'Password tertulis di sampul kartu, selamat beristirahat!'],
            ['Cukup', '没有了，谢谢。', 'Méiyǒu le, xièxie.', 6, 'Sopan dan ringkas.', '祝您旅途愉快！', 'Selamat menikmati perjalanan!'],
            ['Acuh', '行了行了，别说了。', 'Xíng le xíng le, bié shuō le.', -20, 'Memotong ucapan staf sangat tidak sopan.', '好的，祝您愉快。', 'Baik, semoga menyenangkan.'],
          ],
        },
      ],
    ),
  ],
  en: [
    makeMultiStepRoleplay(
      'en_meeting',
      'Client Briefing & TOEIC Workplace',
      '💬 BUSINESS',
      'Global Tech Briefing Call',
      [
        {
          speakerName: 'Project Director',
          jp: 'Welcome! Could you give us a quick update on this week’s deployment timeline?',
          romaji: 'Business English • CEFR C1',
          id: 'Selamat datang! Bisakah Anda beri pembaruan singkat soal jadwal rilis minggu ini?',
          opts: [
            ['Executive Clear & Concise', 'Certainly! Testing is complete, and we are on track to deploy on schedule this Friday.', 'Executive C1', 15, 'Excellent! "Certainly" + "on track to deploy on schedule" is clear executive English.', 'Wonderful news—thank you for keeping everything on track.', 'Kabar bagus—terima kasih sudah menjaga semuanya sesuai jadwal.'],
            ['Casual Acceptable', 'Sure, yeah, it looks mostly okay for Friday maybe.', 'Informal', 5, 'Avoid vague hedges ("looks mostly okay maybe") in client updates.', 'Alright, please confirm once final QA signs off.', 'Baik, konfirmasi lagi setelah QA selesai ya.'],
            ['Unprofessional', 'No idea, I didn’t check my emails today.', 'Blunt', -20, 'Avoid unprepared and dismissive replies in professional calls.', 'Please review the tracker and follow up shortly.', 'Mohon cek tracker dan segera beri kabar kembali.'],
          ],
        },
        {
          speakerName: 'Project Director',
          jp: 'We also noticed latency spikes during peak traffic yesterday. Any insight on that?',
          romaji: 'Root-cause communication',
          id: 'Kami juga melihat lonjakan latensi saat jam sibuk kemarin. Ada temuan soal itu?',
          opts: [
            ['Structured Action Plan', 'Yes, we traced it to an unindexed query and already have a patch staged for tonight’s window.', 'Clear Ownership', 15, 'Great! States root cause + action taken concisely without jargon overload.', 'Perfect, please share the post-patch metrics tomorrow morning.', 'Sempurna, mohon bagikan metrik pasca-patch besok pagi.'],
            ['Vague Answer', 'The server got slow for a bit, we’ll fix it soon.', 'Too Brief', 5, 'Give concrete details on root cause and target fix time.', 'Keep us posted once it stabilizes.', 'Kabari kami begitu sudah stabil.'],
            ['Blame Shifting', 'Not my fault, the cloud provider is probably broken.', 'Unconstructive', -20, 'Never deflect blame without verified telemetry in client briefings.', 'We expect clearer diagnostics moving forward.', 'Kami berharap diagnosa yang lebih jelas ke depannya.'],
          ],
        },
        {
          speakerName: 'Project Director',
          jp: 'Thanks! Will you send over the release checklist before we wrap up?',
          romaji: 'Meeting wrap-up',
          id: 'Terima kasih! Bisakah Anda kirimkan checklist rilis sebelum kita tutup?',
          opts: [
            ['Proactive Follow-Up', 'Absolutely—I’ll upload the signed checklist and share the link in this channel within ten minutes.', 'Reliable Closing', 15, 'Spot-on! Confirms deliverable, location, and exact turnaround.', 'Much appreciated! Have a great rest of your day.', 'Sangat dihargai! Semoga sisa harinya menyenangkan.'],
            ['Short Reply', 'Okay, I will send it later today.', 'Neutral', 6, 'Specify an exact time window to reassure stakeholders.', 'Thanks, talk soon.', 'Terima kasih, sampai jumpa lagi.'],
            ['Dismissive', 'Maybe if I have time after lunch.', 'Unreliable', -20, 'Treating a release checklist casually creates client distrust.', 'Please prioritize that today.', 'Mohon prioritaskan itu hari ini.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'en_airport',
      'International Airport & Immigration (CEFR B2)',
      '✈️ HEATHROW',
      'Boarding & Customs Desk, London',
      [
        {
          speakerName: 'Airline Agent',
          jp: 'Good morning! May I see your passport and boarding pass, please?',
          romaji: 'Travel English • Polite Request',
          id: 'Selamat pagi! Boleh saya lihat paspor dan boarding pass Anda?',
          opts: [
            ['Courteous & Clear', 'Good morning! Here are my passport and boarding pass. Could I confirm whether the flight is on time?', 'Polite B2', 15, 'Polite greeting + indirect question ("Could I confirm whether...") sounds natural and refined.', 'Yes, we are boarding on schedule at Gate 14.', 'Ya, boarding tepat waktu di Gate 14.'],
            ['Short Okay', 'Here you go.', 'Minimal', 6, 'Polite enough; adding a greeting makes interaction smoother.', 'Thank you, proceed ahead.', 'Terima kasih, silakan lanjut.'],
            ['Rude', 'Why do you keep checking my ticket?', 'Hostile', -20, 'Standard security verification should always be answered cooperatively.', 'Sir/Ma’am, please cooperate with boarding checks.', 'Mohon kerja samanya dengan pemeriksaan boarding.'],
          ],
        },
        {
          speakerName: 'Airline Agent',
          jp: 'Your carry-on bag looks slightly oversized. Would you mind checking it at the gate?',
          romaji: 'Negotiating politely',
          id: 'Tas kabin Anda tampak agak besar. Apakah bersedia dimasukkan ke bagasi di gate?',
          opts: [
            ['Cooperative & Polite', 'Of course, that’s no problem at all—let me take out my laptop and batteries first.', 'Safety Aware', 15, 'Smart & courteous! Taking out lithium batteries shows great international travel awareness.', 'Thank you for remembering the battery rule! Here is your tag.', 'Terima kasih sudah ingat aturan baterai! Ini tag bagasinya.'],
            ['Reluctant', 'Okay, if I really have to.', 'Slightly Grumpy', 5, 'Acceptable, though a friendlier tone keeps things smooth.', 'Thank you, here is your baggage receipt.', 'Terima kasih, ini resi bagasi Anda.'],
            ['Refusing Loudly', 'No way! I’m taking it on board no matter what!', 'Argumentative', -20, 'Refusing crew instructions can lead to denied boarding.', 'I must ask you to comply with cabin safety rules.', 'Anda wajib mematuhi aturan keselamatan kabin.'],
          ],
        },
        {
          speakerName: 'Airline Agent',
          jp: 'You’re all set! Enjoy your flight to Tokyo.',
          romaji: 'Friendly closing',
          id: 'Semua sudah siap! Selamat menikmati penerbangan Anda ke Tokyo.',
          opts: [
            ['Warm Appreciation', 'Thank you very much for your help today—have a wonderful shift!', 'Warm C1', 15, 'Warm, natural, and courteous farewell.', 'You’re very welcome! Safe travels!', 'Sama-sama! Selamat jalan!'],
            ['Brief Thanks', 'Thanks, bye.', 'Casual', 6, 'Fine and polite.', 'Have a good flight.', 'Selamat terbang.'],
            ['Silent Walk-off', 'About time you finished.', 'Sarcastic', -20, 'Sarcastic remarks are impolite to helpful staff.', 'Safe travels.', 'Semoga selamat di jalan.'],
          ],
        },
      ],
    ),
  ],
  id: [
    makeMultiStepRoleplay(
      'id_office',
      'Rapat & Korespondensi Baku (BIPA/UKBI)',
      '💬 KANTOR ID',
      'Ruang Rapat Kementerian / Kantor Jakarta',
      [
        {
          speakerName: 'Ketua Panitia',
          jp: 'Selamat pagi! Bagaimana persiapan naskah kerja sama untuk tamu siang nanti?',
          romaji: 'Bahasa Indonesia Baku • EYD V',
          id: 'Pertanyaan pembuka persiapan acara resmi',
          opts: [
            ['Ragam Resmi & Santun', 'Selamat pagi, Pak. Seluruh draf telah kami tinjau dan siap ditandatangani pukul satu.', 'EYD V / UKBI', 15, 'Sangat baik! Struktur kalimat efektif, baku ("telah kami tinjau", "ditandatangani").', 'Terima kasih atas kesigapan tim Anda!', 'Apresiasi atas kesiapan tim'],
            ['Semi-Formal Lisan', 'Pagi Pak, sudah beres kok tinggal nanti dicek lagi.', 'Semi-formal', 5, 'Hindari partikel lisan "kok" dan kata "beres" pada forum dinas resmi.', 'Baik, pastikan diperiksa kembali sebelum acara.', 'Konfirmasi tindak lanjut'],
            ['Tidak Baku / Slang', 'Santai aja, gampang itu entar juga kelar.', 'Slang', -20, 'Ragam gaul tidak sesuai untuk konteks rapat dinas Indonesia.', 'Mohon gunakan bahasa kerja yang tertib dan jelas.', 'Teguran profesional'],
          ],
        },
        {
          speakerName: 'Ketua Panitia',
          jp: 'Apakah ada bagian lampiran anggaran yang perlu direvisi sebelum dicetak?',
          romaji: 'Diskusi detail naskah',
          id: 'Pertanyaan tentang revisi dokumen resmi',
          opts: [
            ['Jelas & Terstruktur', 'Ada satu poin di halaman tiga mengenai rincian biaya transportasi yang sudah kami perbarui.', 'Baku & Tepat', 15, 'Bagus sekali! Menggunakan kata baku "rincian", "mengenai", dan kalimat aktif-pasif tertib.', 'Bagus, silakan kirim salinan finalnya ke sekretariat.', 'Instruksi arsip final'],
            ['Agak Kabur', 'Kayaknya sih aman semua, Pak.', 'Kurang pasti', 5, 'Hindari "kayaknya sih" dalam penyampaian laporan kerja resmi.', 'Tolong pastikan lagi sebelum digandakan.', 'Peringatan verifikasi'],
            ['Meremehkan', 'Nggak usah dicek, orangnya juga nggak bakal baca.', 'Tidak etis', -20, 'Mengabaikan akurasi dokumen dinas sangat tidak profesional.', 'Ketelitian naskah wajib dijaga!', 'Teguran keras'],
          ],
        },
        {
          speakerName: 'Ketua Panitia',
          jp: 'Baik, kalau begitu silakan sambut delegasi tamu di lobi utama pukul 12.45 ya.',
          romaji: 'Penugasan & Penutup Rapat',
          id: 'Arahan penutup sebelum acara dimulai',
          opts: [
            ['Siap & Hormat', 'Baik, Pak. Saya akan bersiap di lobi lima belas menit sebelum tamu tiba. Terima kasih.', 'Santun Baku', 15, 'Sempurna! Mengonfirmasi lokasi, waktu, dan ucapan terima kasih yang santun.', 'Terima kasih, semoga acara berjalan lancar!', 'Harapan kelancaran acara'],
            ['Singkat', 'Siap, Pak.', 'Ringkas', 6, 'Cukup baik, meski mengulang detail komitmen lebih meyakinkan.', 'Oke, silakan bertugas.', 'Persetujuan singkat'],
            ['Mengeluh', 'Waduh, panas di luar, orang lain aja dong Pak.', 'Tidak kooperatif', -20, 'Menolak tugas tim dengan alasan sepele tidak profesional.', 'Mohon jalankan tanggung jawab sesuai pembagian tugas.', 'Teguran disiplin'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'id_campus',
      'Konsultasi Skripsi & Akademik (BIPA 5–6)',
      '🎓 KAMPUS UI',
      'Ruang Bimbingan Dosen Universitas Indonesia',
      [
        {
          speakerName: 'Dosen Pembimbing',
          jp: 'Selamat siang! Bagian metodologi penelitian Anda kemarin sudah saya baca.',
          romaji: 'Ragam Ilmiah / Akademik',
          id: 'Pembukaan sesi bimbingan skripsi',
          opts: [
            ['Akademik Santun', 'Selamat siang, Ibu. Terima kasih banyak sudah meluangkan waktu meninjau draf saya.', 'Santun Akademik', 15, 'Tepat! Sapaan hormat dan apresiasi jelas membuka bimbingan dengan baik.', 'Sama-sama. Ada beberapa catatan penting di bab tiga ya.', 'Dosen memberi tanggapan'],
            ['Terlalu Santai', 'Siang Bu, gimana bagus kan bab tiganya?', 'Kurang formal', 5, 'Gunakan kalimat lebih rendah hati dan baku kepada dosen pembimbing.', 'Mari kita bahas kekurangannya dulu.', 'Dosen mengajak diskusi'],
            ['Tidak Sopan', 'Akhirnya dibaca juga ya Bu, lama banget.', 'Menyindir', -20, 'Menyindir dosen pembimbing melanggar etika akademik Indonesia.', 'Harap jaga sopan santun dalam komunikasi akademik.', 'Teguran etika'],
          ],
        },
        {
          speakerName: 'Dosen Pembimbing',
          jp: 'Populasi sampel Anda masih terlalu kecil untuk analisis kuantitatif. Bagaimana rencananya?',
          romaji: 'Tanggapan kritik ilmiah',
          id: 'Masukan perbaikan jumlah responden',
          opts: [
            ['Terbuka & Solutif', 'Terima kasih atas masukannya, Ibu. Saya berencana memperluas penyebaran kuesioner ke dua fakultas tambahan.', 'Konstruktif', 15, 'Mantap! Menerima masukan ilmiah dengan solusi terukur ("memperluas penyebaran kuesioner").', 'Langkah bagus! Dengan begitu datanya akan jauh lebih valid.', 'Dosen menyetujui rencana'],
            ['Pasrah', 'Oh ya Bu? Ya sudah nanti saya coba cari lagi.', 'Kurang rencana', 5, 'Baik, lebih baik sampaikan metode penambahannya secara spesifik.', 'Susun jadwal pengumpulannya ya.', 'Arahan lanjut'],
            ['Membantah Kasar', 'Nggak penting banyak-banyak Bu, segini juga cukup.', 'Defensif', -20, 'Menolak kaidah metodologi secara kasar tidak layak di forum akademik.', 'Standar ilmiah tetap harus dipenuhi.', 'Penegasan dosen'],
          ],
        },
        {
          speakerName: 'Dosen Pembimbing',
          jp: 'Silakan perbaiki dalam dua minggu, lalu kirimkan kembali sebelum seminar proposal.',
          romaji: 'Kesepakatan tenggat waktu',
          id: 'Penutupan sesi bimbingan',
          opts: [
            ['Komitmen Rapi', 'Baik, Ibu. Seluruh catatan sudah saya rangkum dan revisinya akan saya kirim sebelum Jumat depan.', 'Disiplin', 15, 'Sangat bagus! Mengulang komitmen tenggat waktu yang realistis dan santun.', 'Baik, saya tunggu hasil revisinya. Semangat!', 'Penutup hangat dosen'],
            ['Oke Saja', 'Siap Bu, nanti saya kirim.', 'Umum', 6, 'Sopan, tambahkan ucapan terima kasih sebagai penutup.', 'Silakan dikerjakan.', 'Penutup singkat'],
            ['Menawar Sembarangan', 'Dua minggu kelamaan Bu, besok aja langsung ACC ya.', 'Memaksa', -20, 'Meminta persetujuan tanpa revisi menyalahi prosedur akademik.', 'Revisi wajib diselesaikan lebih dulu.', 'Penolakan tegas'],
          ],
        },
      ],
    ),
  ],
  de: [
    makeMultiStepRoleplay(
      'de_office',
      'Termin & Kundengespräch (Goethe)',
      '💬 BERLIN',
      'Büro in Berlin • Besprechung mit Kundin',
      [
        {
          speakerName: 'Projektleiterin (Frau Weber)',
          jp: 'Guten Tag! Könnten wir das Treffen wegen neuer Daten auf Donnerstag verschieben?',
          romaji: 'Goethe B1/B2 • Sie-Form',
          id: 'Selamat siang! Bisakah kita menggeser rapat ke hari Kamis karena ada data baru?',
          opts: [
            ['Höflich mit Konjunktiv II', 'Selbstverständlich! Donnerstag um 10 Uhr würde mir sehr gut passen.', 'Sie-Form + würde', 15, 'Ausgezeichnet! "Selbstverständlich" + Konjunktiv II ("würde passen") = sangat sopan.', 'Wunderbar, dann trage ich Donnerstag um 10 Uhr ein!', 'Luar biasa, saya catat Kamis jam 10!'],
            ['Sachlich Neutral', 'Ja, Donnerstag geht.', 'Kurz', 6, 'Benar namun terlalu singkat; tambahkan sapaan atau jam yang cocok.', 'Gut, bis Donnerstag.', 'Baik, sampai Kamis.'],
            ['Unhöflich (du/Imperativ)', 'Nein, mach das heute fertig!', 'Imperativ', -20, 'Memakai "du" dan perintah kasar ke klien/atasan di Jerman dianggap tidak sopan.', 'Bitte bleiben Sie beim höflichen Sie.', 'Harap tetap gunakan bentuk sopan Sie.'],
          ],
        },
        {
          speakerName: 'Projektleiterin (Frau Weber)',
          jp: 'Sollen wir außerdem Herrn Klein aus der IT-Abteilung dazu einladen?',
          romaji: 'Koordination im Team',
          id: 'Perlukah kita juga mengundang Pak Klein dari divisi IT?',
          opts: [
            ['Konstruktiv & Höflich', 'Das halte ich für eine sehr gute Idee, da wir auch technische Fragen klären müssen.', 'Nebensatz mit da', 15, 'Sehr gut! Pemakaian anak kalimat "da ..." (karena) dan frasa formal sangat rapi.', 'Einverstanden, ich schreibe ihm gleich eine E-Mail.', 'Setuju, saya langsung kirim email ke beliau.'],
            ['Kurz', 'Ja, kann man machen.', 'Umgangssprachlich', 5, 'Agak terlalu santai; gunakan "Ja, das wäre sinnvoll".', 'Gut, ich lade ihn ein.', 'Baik, saya undang dia.'],
            ['Abweisend', 'Auf keinen Fall, der redet zu viel.', 'Respektlos', -20, 'Mengomentari rekan secara meremehkan sangat tidak profesional.', 'So sollten wir nicht über Kollegen sprechen.', 'Kita tidak semestinya bicara begitu soal kolega.'],
          ],
        },
        {
          speakerName: 'Projektleiterin (Frau Weber)',
          jp: 'Vielen Dank! Könnten Sie mir vorher noch die aktuelle Präsentation schicken?',
          romaji: 'Abschluss',
          id: 'Terima kasih banyak! Bisakah Anda kirim presentasi terbarunya sebelum rapat?',
          opts: [
            ['Zuverlässige Zusage', 'Sehr gern, Frau Weber! Sie erhalten die Unterlagen noch heute Nachmittag.', 'Formelle Zusage', 15, 'Perfekt! Memanggil nama dengan sopan + janji waktu jelas ("noch heute Nachmittag").', 'Bestens, vielen Dank und bis Donnerstag!', 'Mantap, terima kasih banyak dan sampai hari Kamis!'],
            ['Einfach', 'Ja, mache ich.', 'Kurz', 6, 'Sopan, tambahkan waktu perkiraan pengiriman.', 'Danke, bis dann.', 'Terima kasih, sampai nanti.'],
            ['Unzuverlässig', 'Schauen wir mal, vielleicht vergesse ich es.', 'Sorglos', -20, 'Memberi kesan tidak bisa diandalkan dalam kerja profesional Jerman.', 'Ich brauche die Präsentation unbedingt rechtzeitig.', 'Saya sangat membutuhkan presentasinya tepat waktu.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'de_station',
      'Am Bahnhof & Service-Schalter (Goethe B1)',
      '🚆 MÜNCHEN',
      'Hauptbahnhof München • DB Reisezentrum',
      [
        {
          speakerName: 'DB-Mitarbeiter',
          jp: 'Guten Tag! Wie kann ich Ihnen heute behilflich sein?',
          romaji: 'Reisezentrum Dialog',
          id: 'Selamat siang! Ada yang bisa saya bantu hari ini?',
          opts: [
            ['Höfliche Bitte', 'Guten Tag! Mein Anschlusszug hatte Verspätung — könnte ich bitte eine neue Verbindung bekommen?', 'Konjunktiv II', 15, 'Prima! "Verspätung haben" + "könnte ich bitte..." tepat dan sangat santun.', 'Natürlich, zeigen Sie mir bitte kurz Ihre Fahrkarte.', 'Tentu, tolong tunjukkan tiket Anda sebentar.'],
            ['Direkt', 'Ich brauche einen anderen Zug nach Berlin.', 'Neutral', 6, 'Jelas, tambahkan sapaan dan kata "bitte".', 'Moment, ich schaue nach.', 'Sebentar, saya cek dulu.'],
            ['Aggressiv', 'Ihre Züge sind immer zu spät! Geben Sie mir sofort ein Ticket!', 'Unfreundlich', -20, 'Nada marah ke petugas loket tidak membantu penyelesaian.', 'Ich helfe Ihnen gern, wenn wir ruhig sprechen.', 'Saya siap membantu jika kita bicara dengan tenang.'],
          ],
        },
        {
          speakerName: 'DB-Mitarbeiter',
          jp: 'Der nächste ICE fährt um 14:20 Uhr auf Gleis 7. Möchten Sie auch einen Sitzplatz reservieren?',
          romaji: 'Zugauskunft',
          id: 'ICE berikutnya berangkat jam 14:20 di peron 7. Apakah Anda juga ingin reservasi kursi?',
          opts: [
            ['Dankbar & Klar', 'Ja, sehr gern, wenn noch ein Fensterplatz frei ist. Vielen Dank!', 'Höflich', 15, 'Tepat dan sopan! Permintaan jelas ("Fensterplatz").', 'Hier ist Ihre neue Verbindung inklusive Sitzplatz!', 'Ini jadwal baru Anda termasuk nomor kursi!'],
            ['Kurz', 'Nein, egal.', 'Etwas schroff', 5, 'Tambahkan "Nein danke" agar lebih sopan.', 'Okay, gute Fahrt.', 'Baik, selamat jalan.'],
            ['Unhöflich', 'Wozu? Ich setze mich einfach irgendwohin!', 'Abweisend', -20, 'Nada kasar kurang pantas terhadap staf yang menawarkan bantuan.', 'Wie Sie wünschen.', 'Terserah Anda.'],
          ],
        },
        {
          speakerName: 'DB-Mitarbeiter',
          jp: 'Ich wünsche Ihnen eine angenehme Weiterreise!',
          romaji: 'Verabschiedung',
          id: 'Semoga perjalanan lanjut Anda menyenangkan!',
          opts: [
            ['Freundlicher Abschied', 'Herzlichen Dank für Ihre schnelle Hilfe! Auf Wiedersehen!', 'Höflich', 15, 'Sempurna! Apresiasi penuh dengan salam resmi "Auf Wiedersehen!".', 'Gern geschehen, auf Wiedersehen!', 'Sama-sama, sampai jumpa!'],
            ['Standard', 'Danke, tschüss!', 'Informell', 6, 'Ramah, namun "Auf Wiedersehen" lebih sesuai di konter resmi.', 'Tschüss!', 'Dadah!'],
            ['Stumm weggehen', 'Na endlich.', 'Unhöflich', -20, 'Ucapan ketus merusak etika komunikasi.', '...', 'Petugas hanya menggeleng.'],
          ],
        },
      ],
    ),
  ],
  nl: [
    makeMultiStepRoleplay(
      'nl_office',
      'Overleg op Kantoor (NT2 / CNaVT)',
      '💬 UTRECHT',
      'Kantoor in Utrecht • Teamoverleg',
      [
        {
          speakerName: 'Teamleider',
          jp: 'Goedemorgen! Is het gelukt om het verslag vóór de vergadering af te ronden?',
          romaji: 'NT2 B1/B2 • Zakelijk',
          id: 'Selamat pagi! Apakah laporan berhasil diselesaikan sebelum rapat?',
          opts: [
            ['Beleefd & Duidelijk', 'Ja hoor, ik heb het verslag zojuist opgestuurd. Zal ik het ook even toelichten?', 'NT2 Zakelijk', 15, 'Heel goed! "zojuist" dan "toelichten" (menjelaskan ringkas) sangat alami di kantor Belanda.', 'Graag! Heel fijn dat het zo snel is gelukt.', 'Dengan senang hati! Bagus sekali sudah beres cepat.'],
            ['Kort maar OK', 'Ja, ik ben klaar.', 'Basis', 6, 'Sopan dan jelas, tambahkan kalimat proaktif agar lebih akrab.', 'Mooi, laten we beginnen.', 'Bagus, mari kita mulai.'],
            ['Onbeleefd', 'Nee, geen zin in gehad.', 'Ongepast', -20, 'Mengatakan "geen zin" (tidak mood) di rapat kerja tidak profesional.', 'We verwachten wel dat afspraken worden nagekomen.', 'Kami harap kesepakatan kerja tetap dipenuhi.'],
          ],
        },
        {
          speakerName: 'Teamleider',
          jp: 'We moeten deze week ook de planning met de klant afstemmen. Heb je daar tijd voor?',
          romaji: 'Werkverdeling',
          id: 'Minggu ini kita juga perlu menyelaraskan jadwal dengan klien. Apakah kamu punya waktu?',
          opts: [
            ['Samenwerkend', 'Zeker, ik kan morgenmiddag wel even met hen bellen en een samenvatting mailen.', 'Constructief', 15, 'Mantap! Penggunaan "afstemmen", "bellen", dan kalimat terstruktur khas kantor Belanda.', 'Top, dat neemt veel werk uit handen!', 'Mantap, itu sangat membantu tim!'],
            ['Twijfelend', 'Misschien vrijdag wel.', 'Vaag', 5, 'Sebutkan kepastian waktu agar tim mudah menjadwalkan.', 'Laat het even weten in de chat.', 'Kabari di chat ya.'],
            ['Afwijsend', 'Dat is niet mijn probleem toch?', 'Oncollegiaal', -20, 'Sikap defensif merusak budaya kerja kolaboratif ("overlegcultuur").', 'We zijn samen verantwoordelijk voor het project.', 'Kita bertanggung jawab bersama atas proyek ini.'],
          ],
        },
        {
          speakerName: 'Teamleider',
          jp: 'Fijn! Zullen we vrijdag om drie uur nog kort evalueren?',
          romaji: 'Afsluiting overleg',
          id: 'Bagus! Bagaimana kalau hari Jumat jam 3 kita evaluasi singkat lagi?',
          opts: [
            ['Akkoord & Positief', 'Prima plan! Ik zet het meteen in de agenda en stuur iedereen een uitnodiging.', 'Proactief', 15, 'Heel netjes! Langsung memasukkan ke agenda & mengirim undangan.', 'Super, bedankt voor je inzet!', 'Luar biasa, terima kasih atas kontribusimu!'],
            ['Kort', 'Is goed.', 'Informal', 6, 'Bisa diterima di tim akrab, tambahkan detail agenda lebih rapi.', 'Tot vrijdag!', 'Sampai Jumat!'],
            ['Onverschillig', 'Alweer een vergadering? Saai zeg.', 'Onprofessioneel', -20, 'Mengeluh secara terbuka tidak sesuai etika kerja.', 'Deze afstemming blijft echt nodig.', 'Koordinasi ini tetap diperlukan.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'nl_shop',
      'Bij de Huisarts & Gemeente (NT2 Inburgering)',
      '🏥 AMSTERDAM',
      'Balie Gezondheidscentrum Amsterdam',
      [
        {
          speakerName: 'Assistente',
          jp: 'Goedemiddag, waarmee kan ik u vandaag helpen?',
          romaji: 'Baliegesprek',
          id: 'Selamat siang, ada yang bisa saya bantu hari ini?',
          opts: [
            ['Duidelijk & Beleefd', 'Goedemiddag! Ik wil graag een afspraak maken bij de huisarts voor volgende week.', 'Beleefd', 15, 'Tepat! "een afspraak maken" + "graag" sangat alami dan santun.', 'Natuurlijk, wat zijn uw klachten precies?', 'Tentu, apa keluhan Anda tepatnya?'],
            ['Simpel', 'Ik moet naar de dokter.', 'Direct', 6, 'Tambahkan "graag" dan sapaan untuk kesopanan.', 'Heeft u al een patiëntnummer?', 'Apakah sudah punya nomor pasien?'],
            ['Ongeduldig', 'Ik wil nu meteen gezien worden!', 'Eisend', -20, 'Di Belanda kunjungan dokter umum wajib membuat janji (afspraak) terlebih dahulu.', 'Zonder spoed werken wij echt op afspraak.', 'Untuk non-darurat kami wajib pakai janji temu.'],
          ],
        },
        {
          speakerName: 'Assistente',
          jp: 'Komt dinsdagochtend om half tien u goed uit?',
          romaji: 'Tijd afspreken',
          id: 'Apakah Selasa pagi jam 09.30 cocok untuk Anda?',
          opts: [
            ['Bevestiging', 'Ja, dinsdag om half tien komt uitstekend uit. Dank u wel!', 'Formeel', 15, 'Ingat! "half tien" di bahasa Belanda berarti 09:30, dan "uitstekend uitkomen" sangat pas.', 'Helemaal goed, dan noteer ik u voor dinsdag 09:30 uur.', 'Baik sekali, saya catat Selasa jam 09:30.'],
            ['Kort', 'Ja is prima.', 'Kort', 6, 'Jelas dan sopan.', 'Tot dinsdag!', 'Sampai Selasa!'],
            ['Bot', 'Nee, kies maar iets anders.', 'Onvriendelijk', -20, 'Berikan alternatif waktu dengan sopan.', 'Welke dag kunt u dan wel?', 'Hari apa Anda bisa kalau begitu?'],
          ],
        },
        {
          speakerName: 'Assistente',
          jp: 'Vergeet niet uw zorgpas en legitimatie mee te nemen!',
          romaji: 'Herinnering',
          id: 'Jangan lupa bawa kartu asuransi kesehatan dan kartu identitas Anda!',
          opts: [
            ['Vriendelijk Dank', 'Ik zal beide meenemen. Heel erg bedankt en een fijne dag verder!', 'Warm', 15, 'Sempurna! Mengingat instruksi & menutup dengan "fijne dag verder".', 'Graag gedaan, beterschap en tot ziens!', 'Sama-sama, semoga lekas sehat dan sampai jumpa!'],
            ['Kort', 'Oké, dank je.', 'Kort', 6, 'Baik dan ringkas.', 'Tot ziens!', 'Sampai jumpa!'],
            ['Nors', 'Ja ja, dat weet ik zelf wel.', 'Geïrriteerd', -20, 'Pengingat petugas balai dimaksudkan untuk membantu kelancaran Anda.', 'Fijn om te horen, tot ziens.', 'Bagus kalau sudah tahu, sampai jumpa.'],
          ],
        },
      ],
    ),
  ],
  ar: [
    makeMultiStepRoleplay(
      'ar_greet',
      'Dialog Akademik & Tamu (APT Fusha)',
      '💬 CONVERSATION',
      'Lobi Konferensi Internasional',
      [
        {
          speakerName: 'Prof. Karim (الدكتور كريم)',
          jp: 'أَهْلًا وَسَهْلًا بِكُمْ! هَلْ هَذِهِ زِيَارَتُكُمُ الأُولَى لِلْجَامِعَةِ؟',
          romaji: 'Ahlan wa sahlan! Hal hādzihi ziyāratukum al-ūlā?',
          id: 'Selamat datang! Apakah ini kunjungan pertama Anda ke universitas ini?',
          opts: [
            ['Fusha Hormat & Hangat', 'أَهْلًا بِكُمْ يَا دُكْتُور! نَعَمْ، هَذِهِ زِيَارَتِي الأُولَى وَأَنَا سَعِيدٌ جِدًّا بِوُجُودِي هُنَا.', 'Fusha Baku', 15, 'مُمْتَاز! Sapaan hormat "يَا دُكْتُور" dan ungkapan bahagia ("سَعِيدٌ جِدًّا") sangat beradab.', 'شَرَّفْتَنَا بِحُضُورِكَ، تَفَضَّلْ بِالْجُلُوسِ.', 'Kehadiran Anda memuliakan kami, silakan duduk.'],
            ['Singkat Jelas', 'نَعَمْ، أَوَّلُ مَرَّةٍ، شُكْرًا.', 'Singkat', 6, 'Benar, namun menambahkan salam balik terasa jauh lebih hangat.', 'أَهْلًا بِكَ.', 'Selamat datang.'],
            ['Kurang Sopan', 'لَا أَعْرِفُ، أَيْنَ الطَّعَامُ؟', 'Kasual kasar', -20, 'Hindari memotong pembicaraan penyambutan secara ketus.', 'مَعْذِرَةً، لِنَبْدَأْ بِالتَّحِيَّةِ أَوَّلًا.', 'Maaf, mari awali dengan salam dulu.'],
          ],
        },
        {
          speakerName: 'Prof. Karim (الدكتور كريم)',
          jp: 'مَا مَوْضُوعُ الْبَحْثِ الَّذِي سَتُقَدِّمُهُ فِي النَّدْوَةِ؟',
          romaji: 'Mā mawḍūʿu l-baḥthi lladzī satuqaddimuhu fī n-nadwah?',
          id: 'Apa topik penelitian yang akan Anda sampaikan dalam seminar?',
          opts: [
            ['Penjelasan Fusha Rapi', 'سَأُقَدِّمُ بَحْثًا حَوْلَ تَعْلِيمِ اللُّغَاتِ بِالتِّقْنِيَّاتِ الْحَدِيثَةِ.', 'Fusha Ilmiah', 15, 'Bagus sekali! Penggunaan "حَوْلَ" (mengenai) dan "التِّقْنِيَّاتِ الْحَدِيثَةِ" tepat secara akademik.', 'مَوْضُوعٌ مُهِمٌّ جِدًّا، نَتَطَلَّعُ لِسَمَاعِهِ!', 'Topik yang sangat penting, kami menantikan penyampaiannya!'],
            ['Ringkas', 'عَنِ التَّعْلِيمِ فَقَطْ.', 'Ringkas', 5, 'Tambahkan detail topik dalam kalimat penuh Fusha.', 'حَسَنًا، بِالتَّوْفِيقِ.', 'Baik, semoga berhasil.'],
            ['Asal Menjawab', 'أَيُّ شَيْءٍ، لَا يَهُمُّ.', 'Apatis', -20, 'Tidak menunjukkan keseriusan ilmiah di konferensi.', 'لَا بُدَّ مِنَ الِاسْتِعْدَادِ الْجَيِّدِ.', 'Diperlukan persiapan yang baik.'],
          ],
        },
        {
          speakerName: 'Prof. Karim (الدكتور كريم)',
          jp: 'تَفَضَّلْ بِالدُّخُولِ إِلَى القَاعَةِ، سَتَبْدَأُ الجَلْسَةُ بَعْدَ خَمْسِ دَقَائِقَ.',
          romaji: 'Tafaḍḍal bi-d-dukhūli ilā l-qāʿah...',
          id: 'Silakan masuk ke aula, sesi akan dimulai lima menit lagi.',
          opts: [
            ['Doa & Terima Kasih', 'جَزَاكُمُ اللَّهُ خَيْرًا يَا دُكْتُور، سَأَدْخُلُ الْآنَ. شُكْرًا عَلَى حُسْنِ اسْتِقْبَالِكُمْ!', 'Adab Fusha', 15, 'Luar biasa! "حُسْنِ اسْتِقْبَالِكُمْ" (sambutan baik Anda) adalah ungkapan adab tinggi.', 'عَفْوًا، وَمَعَ السَّلَامَةِ!', 'Sama-sama, semoga berjalan lancar!'],
            ['Singkat', 'شُكْرًا، حَسَنًا.', 'Singkat', 6, 'Baik, ucapkan apresiasi atas sambutannya.', 'تَفَضَّلْ.', 'Silakan.'],
            ['Kasar', 'طَيِّبْ، لَا تَسْتَعْجِلْنِي.', 'Ketus', -20, 'Menjawab pembimbing senior secara ketus tidak santun.', 'نَرْجُو الاحْتِرَامَ الْمُتَبَادَلَ.', 'Kami harap saling menghormati.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'ar_market',
      'Pasar Buku & Belanja Kairo (APT B1)',
      '📚 CAIRO SOUK',
      'Toko Buku Klasik & Alat Tulis, Kairo',
      [
        {
          speakerName: 'Penjual (البائع)',
          jp: 'السَّلَامُ عَلَيْكُمْ! تَفَضَّلْ، مَاذَا تَطْلُبُ؟',
          romaji: 'As-salāmu ʿalaykum! Tafaḍḍal, mādzā taṭlub?',
          id: 'Assalamu’alaikum! Silakan, buku apa yang sedang Anda cari?',
          opts: [
            ['Salam & Permintaan Santun', 'وَعَلَيْكُمُ السَّلَامُ! أَبْحَثُ عَنْ مُعْجَمٍ عَرَبِيٍّ مُيَسَّرٍ لِلْمُتَعَلِّمِينَ، هَلْ هُوَ مَتَوَفِّرٌ؟', 'Fusha B1', 15, 'Sempurna! Membalas salam penuh + "أَبْحَثُ عَنْ" (saya sedang mencari) sangat fasih.', 'نَعَمْ، عِنْدَنَا طَبْعَةٌ جَدِيدَةٌ مُمْتَازَةٌ هُنَا.', 'Ya, kami punya edisi baru yang sangat bagus di sini.'],
            ['Singkat', 'أُرِيدُ قَامُوسًا.', 'Singkat', 6, 'Jangan lupa membalas salam "وَعَلَيْكُمُ السَّلَامُ" sebelum meminta.', 'حَسَنًا، أَيُّ نَوْعٍ؟', 'Baik, jenis yang mana?'],
            ['Kasar', 'أَعْطِنِي أَيَّ كِتَابٍ بِسُرْعَةٍ!', 'Menuntut', -20, 'Mengabaikan salam dan bersikap kasar kurang beradab.', 'مَهْلًا يَا أَخِي، تَكَلَّمْ بِلُطْفٍ.', 'Pelan-pelan saudaraku, bicaralah dengan lembut.'],
          ],
        },
        {
          speakerName: 'Penjual (البائع)',
          jp: 'سِعْرُ هَذَا الْمُعْجَمِ خَمْسُونَ جُنَيْهًا، هَلْ يُنَاسِبُكَ؟',
          romaji: 'Siʿru hādzā l-muʿjami khamsūna junayhan...',
          id: 'Harga kamus ini lima puluh pound, apakah cocok untuk Anda?',
          opts: [
            ['Tawar-Menawar Santun', 'السِّعْرُ مَعْقُولٌ جِدًّا، وَهَلْ يُمْكِنُ خَصْمٌ بَسِيطٌ لِلطُّلَّابِ؟', 'Santun', 15, 'Tepat! "السِّعْرُ مَعْقُولٌ" + bertanya diskon pelajar secara halus sangat alami.', 'بِالطَّبْعِ، لِأَجْلِ الطُّلَّابِ أَرْبَعُونَ فَقَطْ!', 'Tentu saja, khusus pelajar cukup empat puluh saja!'],
            ['Langsung Beli', 'نَعَمْ، سَآخُذُهُ.', 'Biasa', 6, 'Jelas dan sopan.', 'تَفَضَّلِ الْكِتَابَ.', 'Silakan ambil bukunya.'],
            ['Menghina Harga', 'هَذَا غَالٍ جِدًّا، أَنْتَ تَسْرِقُ النَّاسَ!', 'Menuduh', -20, 'Menuduh pedagang secara kasar merusak hubungan jual beli.', 'هَذَا هُوَ السِّعْرُ العَادِلُ، السَّلَامُ عَلَيْكُمْ.', 'Ini harga wajar, silakan cari di tempat lain.'],
          ],
        },
        {
          speakerName: 'Penjual (البائع)',
          jp: 'تَفَضَّلْ، وَهَذِهِ هَدِيَّةٌ صَغِيرَةٌ مَعَ الْكِتَابِ!',
          romaji: 'Tafaḍḍal, wa hādzihi hadiyyatun ṣaghīrah...',
          id: 'Silakan, dan ini hadiah kecil (pembatas buku) bersama bukunya!',
          opts: [
            ['Apresiasi Hangat', 'بَارَكَ اللَّهُ فِيكَ وَأَكْرَمَكَ! شُكْرًا جَزِيلًا، إِلَى اللِّقَاءِ.', 'Fusha Hangat', 15, 'Indah sekali! Doa terima kasih yang ramah dan salam perpisahan "إِلَى اللِّقَاءِ".', 'فِي أَمَانِ اللَّهِ، نَسْعَدُ بِزِيَارَتِكَ دَائِمًا!', 'Semoga dalam lindungan Allah, kami senang dikunjungi lagi!'],
            ['Terima Kasih', 'شُكْرًا، مَعَ السَّلَامَةِ.', 'Biasa', 6, 'Sopan dan benar.', 'مَعَ السَّلَامَةِ.', 'Sampai jumpa.'],
            ['Meremehkan', 'مَا فَائِدَةُ هَذِهِ الْوَرَقَةِ؟', 'Tidak berterima kasih', -20, 'Menolak niat baik penjual dengan sinis sangat tidak pantas.', 'مَعْذِرَةً يَا سَيِّدِي.', 'Maaf ya Pak.'],
          ],
        },
      ],
    ),
  ],
  fr: [
    makeMultiStepRoleplay(
      'fr_cafe',
      'Accueil & Bureau à Paris (DELF)',
      '💬 PARIS',
      'Réception d’entreprise à Paris',
      [
        {
          speakerName: 'Responsable (Mme Laurent)',
          jp: 'Bonjour ! Vous avez rendez-vous avec la direction cet après-midi ?',
          romaji: 'DELF B1 • Vouvoiement',
          id: 'Selamat siang! Apakah Anda punya janji temu dengan direksi siang ini?',
          opts: [
            ['Poli (Vous + Conditionnel)', 'Bonjour Madame ! Oui tout à fait, j’ai rendez-vous à quatorze heures. Pourriez-vous m’indiquer la salle ?', 'DELF Politesse', 15, 'Parfait ! "Pourriez-vous..." (Conditionnel de politesse) est la norme en France.', 'Bien sûr ! C’est au deuxième étage, juste à droite.', 'Tentu! Di lantai dua, tepat di sebelah kanan.'],
            ['Correct mais Sec', 'Oui, à 14h.', 'Court', 5, 'En français, commencez toujours par "Bonjour Madame/Monsieur".', 'Très bien, montez au deuxième étage.', 'Baik, silakan naik ke lantai dua.'],
            ['Trop familier (Tu)', 'Salut ! Ouais c’est où la salle ?', 'Familier', -20, 'Jangan gunakan "tu / ouais / salut" kepada staf/atasan resmi di Prancis.', 'Merci d’utiliser le vouvoiement dans ce bâtiment.', 'Harap gunakan kata sapaan sopan vous di gedung ini.'],
          ],
        },
        {
          speakerName: 'Responsable (Mme Laurent)',
          jp: 'Souhaitez-vous un café ou un verre d’eau pendant que j’annonce votre arrivée ?',
          romaji: 'Hospitalité au bureau',
          id: 'Apakah Anda ingin kopi atau segelas air sementara saya kabarkan kedatangan Anda?',
          opts: [
            ['Formule Élégante', 'C’est très aimable à vous, Madame. Je prendrai volontiers un verre d’eau, merci beaucoup !', 'DELF B2', 15, 'Très élégant ! "C’est très aimable à vous" + "volontiers" menunjukkan sopan santun tinggi.', 'Voici votre verre d’eau. Le directeur va vous recevoir tout de suite.', 'Ini segelas air Anda. Direktur akan segera menemui Anda.'],
            ['Simple', 'Non merci.', 'Neutre', 6, 'Sopan dan jelas; menambahkan "c’est gentil" membuatnya lebih hangat.', 'Très bien, veuillez patienter ici.', 'Baik, silakan tunggu di sini.'],
            ['Grossier', 'Dépêche-toi plutôt d’appeler le patron.', 'Impoli', -20, 'Menyuruh resepsionis dengan kata kasar "dépêche-toi" tidak dapat diterima.', 'Un peu de patience, s’il vous plaît.', 'Harap bersabar sedikit, ya.'],
          ],
        },
        {
          speakerName: 'Responsable (Mme Laurent)',
          jp: 'Voici votre badge visiteur. N’hésitez pas si vous avez besoin d’aide !',
          romaji: 'Clôture courtoise',
          id: 'Ini kartu tanda tamu Anda. Jangan ragu jika butuh bantuan!',
          opts: [
            ['Remerciement Complet', 'Je vous remercie infiniment pour votre accueil, Madame. Bonne fin de journée !', 'Politesse C1', 15, 'Parfait ! Apresiasi jelas beserta ucapan salam penutup yang hangat.', 'Merci à vous, bon entretien !', 'Terima kasih kembali, semoga pertemuan Anda sukses!'],
            ['Bref', 'Merci, au revoir.', 'Court', 6, 'Baik dan sopan.', 'Au revoir !', 'Sampai jumpa!'],
            ['Indifférent', 'Ouais, c’est bon.', 'Familier', -20, 'Terlalu kasual untuk suasana kantor resmi di Prancis.', 'Bonne journée.', 'Selamat siang.'],
          ],
        },
      ],
    ),
    makeMultiStepRoleplay(
      'fr_boulangerie',
      'À la Boulangerie & Café (DELF A2/B1)',
      '🥐 LYON',
      'Boulangerie Artisanale à Lyon',
      [
        {
          speakerName: 'Boulangère',
          jp: 'Bonjour Monsieur/Madame ! Qu’est-ce qui vous ferait plaisir ce matin ?',
          romaji: 'Service en boulangerie',
          id: 'Selamat pagi! Apa yang ingin Anda pesan pagi ini?',
          opts: [
            ['Conditionnel Poli', 'Bonjour Madame ! Je voudrais deux croissants au beurre et une baguette tradition, s’il vous plaît.', 'Je voudrais', 15, 'Excellent ! Selalu pakai "Bonjour" + "Je voudrais..." + "s’il vous plaît" di toko roti Prancis.', 'Tout de suite ! Ils sortent juste du four.', 'Segera! Itu baru saja keluar dari oven.'],
            ['Direct sans Conditionnel', 'Donnez-moi un croissant.', 'Direct', 5, 'Di Prancis "Donnez-moi" terdengar terlalu memerintah; ganti dengan "Je voudrais".', 'Voilà, autre chose ?', 'Ini dia, ada lagi?'],
            ['Oublier "Bonjour"', 'Un pain vite !', 'Très impoli', -20, 'Masuk toko di Prancis tanpa mengucap "Bonjour" dianggap sangat tidak sopan.', 'On dit d’abord bonjour ici !', 'Di sini kita selalu menyapa Bonjour lebih dulu!'],
          ],
        },
        {
          speakerName: 'Boulangère',
          jp: 'Et avec ceci ? Vous désirez prendre un café sur place ou à emporter ?',
          romaji: 'Choix de commande',
          id: 'Ada tambahan lagi? Ingin kopi minum di tempat atau dibawa pulang?',
          opts: [
            ['Précis & Poli', 'Un café allongé à emporter, s’il vous plaît. Puis-je payer par carte bancaire ?', 'Naturel B1', 15, 'Mantap! "à emporter" dan "puis-je payer par carte" sangat praktis dan sopan.', 'Bien sûr ! Ça fera six euros cinquante.', 'Tentu! Totalnya enam euro lima puluh sen.'],
            ['Court', 'À emporter, merci.', 'Simple', 6, 'Jelas dan sopan.', 'D’accord, six euros cinquante.', 'Baik, enam euro lima puluh.'],
            ['Impatient', 'Juste mon café, pas de questions.', 'Brusque', -20, 'Menjawab ketus merusak interaksi hangat di kafe lokal.', 'Voici votre commande.', 'Ini pesanan Anda.'],
          ],
        },
        {
          speakerName: 'Boulangère',
          jp: 'Voilà votre sac et votre monnaie. Bonne journée !',
          romaji: 'Au revoir chaleureux',
          id: 'Ini tas dan kembalian Anda. Semoga harinya menyenangkan!',
          opts: [
            ['Chaleureux', 'Merci beaucoup, bonne journée à vous aussi ! Au revoir Madame !', 'Courtois', 15, 'Sempurna! Membalas ucapan "bonne journée à vous aussi" khas Prancis.', 'À bientôt !', 'Sampai jumpa lagi!'],
            ['Bref', 'Merci, salut.', 'Informel', 6, 'Lebih cocok memakai "Au revoir" kepada pemilik toko yang belum akrab.', 'Au revoir.', 'Sampai jumpa.'],
            ['Silencieux', 'C’est cher.', 'Désagréable', -20, 'Menggerutu tanpa terima kasih tidak pantas.', 'Bonne journée quand même.', 'Semoga harinya tetap baik.'],
          ],
        },
      ],
    ),
  ],
};

export function getRoleplayScenarios(studyLang: StudyLanguage): SSWScenario[] {
  if (studyLang === 'ja') return SSW_SCENARIOS;
  return NON_JA_ROLEPLAY[studyLang] || SSW_SCENARIOS;
}

// All target Kanji verified present inside data/kanji.json
export const RADICAL_BUILD_PUZZLES: RadicalPuzzle[] = [
  { kanji: '星', radicals: ['日', '生'], meaningId: 'bintang (hoshi)', reading: 'セイ / ほし', distractors: ['月', '木', '口', '火'] },
  { kanji: '男', radicals: ['田', '力'], meaningId: 'pria (otoko)', reading: 'ダン / おとこ', distractors: ['女', '山', '心', '手'] },
  { kanji: '炎', radicals: ['火', '火'], meaningId: 'kobaran api (honoo)', reading: 'エン / ほのお', distractors: ['水', '木', '土', '金'] },
  { kanji: '森', radicals: ['木', '林'], meaningId: 'hutan lebat (mori)', reading: 'シン / もり', distractors: ['火', '山', '田', '石'] },
  { kanji: '休', radicals: ['亻', '木'], meaningId: 'istirahat (yasumu)', reading: 'キュウ / やすむ', distractors: ['日', '月', '火', '田'] },
  { kanji: '話', radicals: ['言', '舌'], meaningId: 'berbicara (hanasu)', reading: 'ワ / はなす', distractors: ['目', '耳', '手', '足'] },
  { kanji: '間', radicals: ['門', '日'], meaningId: 'antara / waktu (aida)', reading: 'カン / あいだ', distractors: ['木', '月', '水', '火'] },
  { kanji: '聞', radicals: ['門', '耳'], meaningId: 'mendengar (kiku)', reading: 'ブン / きく', distractors: ['目', '口', '手', '日'] },
  { kanji: '問', radicals: ['門', '口'], meaningId: 'pertanyaan (tou)', reading: 'モン / とう', distractors: ['耳', '目', '田', '木'] },
  { kanji: '名', radicals: ['夕', '口'], meaningId: 'nama (na)', reading: 'メイ / な', distractors: ['日', '月', '耳', '手'] },
  { kanji: '思', radicals: ['田', '心'], meaningId: 'berpikir (omou)', reading: 'シ / おもう', distractors: ['口', '力', '耳', '火'] },
  { kanji: '安', radicals: ['宀', '女'], meaningId: 'murah / tenang (yasui)', reading: 'アン / やすい', distractors: ['男', '子', '木', '田'] },
  { kanji: '時', radicals: ['日', '寺'], meaningId: 'waktu / jam (toki)', reading: 'ジ / とき', distractors: ['月', '門', '木', '火'] },
  { kanji: '語', radicals: ['言', '吾'], meaningId: 'bahasa / kata (kataru)', reading: 'ゴ / かたる', distractors: ['舌', '心', '山', '川'] },
  { kanji: '読', radicals: ['言', '売'], meaningId: 'membaca (yomu)', reading: 'ドク / よむ', distractors: ['耳', '目', '田', '火'] },
  { kanji: '答', radicals: ['⺮', '合'], meaningId: 'jawaban (kotae)', reading: 'トウ / こたえ', distractors: ['言', '門', '心', '水'] },
];

export function renderMechaZukanCatalog(
  gridEl: HTMLElement,
  characters: CharacterData[],
  filterEl: ElementType | 'all',
  query: string,
  defeatedIds: number[],
  onSpeakWord: (text: string) => void,
  onSelectFighter: (index: number) => void,
  lang: AppLanguage = 'id',
): void {
  const safe = normalizeLanguage(lang);
  const safeQuery = query
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const pickTxt: Record<AppLanguage, string> = { id: 'Pakai', en: 'Select', nl: 'Kies', zh: '出战', de: 'Wählen' };
  const emptyTxt: Record<AppLanguage, string> = {
    id: `Tidak ada Chibi Mecha yang cocok dengan "${safeQuery}".`,
    en: `No Chibi Mecha matches "${safeQuery}".`,
    nl: `Geen Chibi Mecha gevonden voor "${safeQuery}".`,
    zh: `没有找到匹配 "${safeQuery}" 的Q版机甲。`,
    de: `Kein Chibi-Mecha passend zu "${safeQuery}".`,
  };
  const q = query.trim().toLowerCase();
  const filtered = characters
    .map((ch, index) => ({ ch, index }))
    .filter(({ ch }) => filterEl === 'all' || ch.element === filterEl)
    .filter(({ ch }) => {
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.name_jp.toLowerCase().includes(q) ||
        ch.title.toLowerCase().includes(q) ||
        ch.specialty.toLowerCase().includes(q)
      );
    });

  if (filtered.length === 0) {
    gridEl.innerHTML = `<div class="zukan-empty">${emptyTxt[safe]}</div>`;
    return;
  }

  gridEl.innerHTML = filtered
    .map(({ ch, index }) => {
      const serial = `MS-${String(index + 1).padStart(3, '0')}`;
      const col = ELEMENT_COLORS[ch.element];
      const portrait = getCharacterPortraitUrl(ch);
      const isCleared = defeatedIds.includes(ch.id);
      const trait = safe === 'id'
        ? (ch.description_id || `${ch.title} (${ch.hp} HP • ATK ${ch.atk})`)
        : (ch.description || `${ch.title} • ${ch.hp} HP • ATK ${ch.atk}`);
      const sigSkill = ch.skills?.[ch.skills.length - 1] || ch.skills?.[0];
      const sigLabel = sigSkill?.name || ch.name_jp;
      const sigSpeak = ch.name_jp;
      return `
        <article class="zukan-card" style="--el-accent:${col};">
          <div class="zukan-card__head">
            <span class="zukan-card__serial">${serial}</span>
            <span class="zukan-card__tag" style="background:${col}22;border-color:${col};">${ch.element.toUpperCase()}</span>
          </div>
          <div class="zukan-card__portrait">
            <img src="${portrait}" alt="${ch.name}" loading="lazy">
          </div>
          <div class="zukan-card__name">${ch.name_jp} (${ch.name})</div>
          <div class="zukan-card__sub">${ch.title} • ${ch.specialty.toUpperCase()}</div>
          <div class="zukan-card__trait">${trait}</div>
          <div class="zukan-card__foot">
            <button type="button" class="zukan-btn-speak" data-zspeak="${sigSpeak}">🔊 ${sigLabel}</button>
            <button type="button" class="zukan-btn-pick" data-zpick="${index}">${isCleared ? `★ ${pickTxt[safe]}` : pickTxt[safe]}</button>
          </div>
        </article>`;
    })
    .join('');

  gridEl.querySelectorAll<HTMLElement>('[data-zspeak]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const txt = btn.dataset.zspeak || '';
      if (txt) onSpeakWord(txt);
    });
  });
  gridEl.querySelectorAll<HTMLElement>('[data-zpick]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.zpick);
      if (Number.isFinite(idx)) onSelectFighter(idx);
    });
  });
}
