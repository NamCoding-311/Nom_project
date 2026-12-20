import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getDb } from '@/lib/db';
import { readSettingsFromDb } from '@/app/api/settings/route';
import type { Product } from '@/lib/types';

function formatVndServer(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const OFF_TOPIC_PATTERNS: { regex: RegExp; pivotIntro: string }[] = [
  {
    regex: /\b(code|python|javascript|java|html|css|react|lap trinh|bug|sql|c\+\+|php|fibonacci)\b/,
    pivotIntro:
      'Chuyện viết code hay lập trình thì Bé Cốm xin nhường các kỹ sư, chứ ở **Tiệm Cốm Nốm** tụi em chỉ chuyên "lập trình" nên những mẻ **Cốm Non Mễ Trì gia truyền 20 năm** dẻo mềm không một lỗi bug thôi ạ!',
  },
  {
    regex: /(\d+\s*[\+\-\*\/x]\s*\d+|giai toan|phuong trinh|dao ham|tich phan|bai tap|viet van|dich tieng)/,
    pivotIntro:
      'Phép tính ngoài sách vở khó mấy em không giải đâu, vì 20 năm nay bếp **Nốm — Cốm Mễ Trì** chỉ thuộc duy nhất một công thức vàng: **Cốm non mới giã + Lá sen tươi + Trà ấm = 100% mê mẩn!**',
  },
  {
    regex: /(thoi tiet|troi mua|troi nang|con bao|nhiet do ngoai troi|du bao)/,
    pivotIntro:
      'Dự báo thời tiết ngoài trời ra sao em không rành, nhưng thời tiết trong lòng chắc chắn sẽ dịu mát ngay khi thưởng thức **Cốm Non Mễ Trì ủ lá sen** thơm lừng hương thu Hà Nội của nhà **Nốm** ạ!',
  },
  {
    regex: /\b(bong da|world cup|arsenal|barca|the thao|lien quan|lol)\b/,
    pivotIntro:
      'Thể thao hay game kịch tính cỡ nào mà thiếu đĩa **Chả Cốm Giò Sống chiên vàng giòn** hay hộp **Mochi Cốm Non Kem Phô Mai** nhà **Nốm** nhâm nhi cùng bạn bè thì tiếc lắm luôn ạ!',
  },
  {
    regex: /(nguoi yeu|crush|that tinh|chia tay|tinh yeu|co don|tam su)/,
    pivotIntro:
      'Chuyện tình cảm ngoài kia có lúc vui lúc buồn, nhưng **Bánh Cốm Mễ Trì Ít Ngọt Nhà Làm (giảm 35% đường)** và **Mochi Cốm Kem Phô Mai** của tiệm **Nốm** thì cam kết chỉ mang lại vị ngọt thanh chữa lành thôi nhé!',
  },
  {
    regex: /(chung khoan|bitcoin|crypto|bat dong san|chinh tri|tong thong|thu do|lich su)/,
    pivotIntro:
      'Tin tức vĩ mô ngoài phạm vi của tiệm cốm rồi ạ — nhưng nếu đầu tư vào một **Set Quà "Thu Hà Nội"** của **Nốm (Cốm Mễ Trì gia truyền 20 năm)** để biếu tặng người thân, đối tác thì em bảo đảm sinh lời 100% thiện cảm!',
  },
];

function buildLocalShopReply(
  question: string,
  products: Product[],
  settings: ReturnType<typeof readSettingsFromDb>
): { reply: string; suggestedProducts: Product[] } {
  const qRaw = question.trim();
  const q = norm(qRaw);

  const bySlug = (part: string) => products.find((p) => p.slug.includes(part));
  const comNon = bySlug('com-non-me-tri') || products[0];
  const comLaMe = bySlug('com-la-me') || products[1];
  const banhCom = bySlug('banh-com') || products[2];
  const chaCom = bySlug('cha-com') || products[4];
  const xoiCom = bySlug('xoi-com') || products[5];
  const mochiCom = bySlug('mochi-com') || products[6];
  const suaChua = bySlug('sua-chua-com') || products[7];
  const setQua = bySlug('set-qua-thu') || products[8];

  const hasShopContext =
    /\b(com|nom|me tri|banh|cha|xoi|mochi|sua chua|la sen|la me|qua bieu|set qua|hop qua|gia|ship|freeship|zalo|qr|vietqr|thanh toan|bao quan|cua hang|tiem)\b/.test(
      q
    );

  // 1. Explicit off-topic trigger (when user isn't asking about shop items) -> Hard guard + Shop Ad
  if (!hasShopContext) {
    for (const item of OFF_TOPIC_PATTERNS) {
      if (item.regex.test(q)) {
        const picks = [comNon, mochiCom].filter(Boolean);
        return {
          reply:
            `${item.pivotIntro}\n\n` +
            `Em là trợ lý riêng của **Nốm — Cốm Mễ Trì gia truyền 20 năm**, chỉ chuyên tâm phục vụ các thức quà từ hạt cốm non thôi ạ. Nhân tiện ghé tiệm, mời anh/chị thử ngay 2 cực phẩm đắt khách nhất hôm nay:\n` +
            `• **${comNon.name}** — chỉ **${formatVndServer(comNon.price)}/${comNon.unit}** (dẻo thơm chuẩn vị Mễ Trì).\n` +
            `• **${mochiCom.name}** — chỉ **${formatVndServer(mochiCom.price)}/${mochiCom.unit}** (mát lạnh béo nhẹ cực cuốn).\n\n` +
            `Đơn từ **300.000đ** được **Freeship nội thành**, thanh toán quét **mã VietQR** trong 3 giây hoặc nhắn Zalo **${settings.zalo_phone}** để bếp ship liền tay nhé!`,
          suggestedProducts: picks,
        };
      }
    }
  }

  // 2. Check direct product/topic intents
  const matchedProducts = products.filter((p) => {
    const pName = norm(p.name);
    const pCat = norm(p.category_name || '');
    const words = pName.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    if (q.includes(pName)) return true;
    if (q.includes('mochi') && pName.includes('mochi')) return true;
    if ((q.includes('sua chua') || q.includes('com rang')) && pName.includes('sua chua')) return true;
    if (q.includes('cha com') && pName.includes('cha com')) return true;
    if (q.includes('xoi com') && pName.includes('xoi com')) return true;
    if (q.includes('banh com') && pName.includes('banh com')) return true;
    if (q.includes('com xao') && pName.includes('com xao')) return true;
    if (q.includes('la me') && pName.includes('la me')) return true;
    if ((q.includes('qua') || q.includes('bieu') || q.includes('hop')) && pCat.includes('qua')) return true;
    if ((q.includes('com tuoi') || q.includes('com non') || q.includes('la sen')) && pCat.includes('com tuoi')) return true;
    const hitCount = words.filter((w) => w !== 'com' && q.includes(w)).length;
    return hitCount >= 2;
  });

  if (/\b(thanh toan|qr|vietqr|chuyen khoan|ngan hang|stk|so tai khoan)\b/.test(q)) {
    return {
      reply:
        `Tại **Nốm — Cốm Mễ Trì 20 Năm**, anh/chị thanh toán cực nhanh bằng **Mã QR Ngân Hàng (VietQR tự động)**:\n\n` +
        `• **Ngân hàng:** ${settings.bank_name}\n` +
        `• **Số tài khoản:** ${settings.bank_account_no}\n` +
        `• **Chủ tài khoản:** ${settings.bank_account_name}\n\n` +
        `Khi anh/chị chọn món vào **Giỏ cốm** và bấm đặt hàng, hệ thống sẽ tự tạo **mã QR điền sẵn đúng số tiền & mã đơn**. Quét xong anh/chị có thể bấm gửi biên lai qua Zalo **${settings.zalo_phone}** để bếp ưu tiên giao hỏa tốc ngay trong 2 giờ ạ!`,
      suggestedProducts: [comNon, setQua].filter(Boolean),
    };
  }

  if (/\b(zalo|lien he|hotline|sdt|so dien thoai|dia chi|o dau|cua hang|tiem|dat si)\b/.test(q)) {
    return {
      reply:
        `Anh/chị có thể liên hệ trực tiếp với lò cốm gia đình **Nốm (20 năm nghề cốm Mễ Trì)** qua:\n\n` +
        `• **Zalo hỗ trợ & đặt sỉ/quà biếu:** **${settings.zalo_phone}** (bấm nút *Zalo Hỗ Trợ* màu xanh trên web là mở chat ngay!)\n` +
        `• **Địa chỉ cơ sở gia truyền:** ${settings.address}\n\n` +
        `Bếp luôn đỏ lửa từ 5h sáng mỗi ngày, cam kết 100% cốm mộc tự nhiên không phẩm màu. Anh/chị chốt thử gói **${comNon.name} (${formatVndServer(comNon.price)})** thưởng thức ngay hôm nay nhé!`,
      suggestedProducts: [comNon, banhCom].filter(Boolean),
    };
  }

  if (/\b(bao quan|de duoc bao lau|han su dung|tu lanh|cap dong|qua dem)\b/.test(q)) {
    return {
      reply:
        `Vì cốm nhà **Nốm (Làng Cốm Mễ Trì 20 năm)** làm mộc 100% không chất bảo quản nên cách giữ cốm ngon nhất như sau ạ:\n\n` +
        `• **Cốm tươi & Cốm lá me:** Dùng ngay trong ngày là dẻo thơm nhất; để ngăn mát được **2 ngày**, hoặc bọc kín cấp đông giữ trọn vị tới **30 ngày** (khi ăn chỉ cần để rã đông tự nhiên hoặc hấp nhẹ).\n` +
        `• **Bánh cốm Mễ Trì ít ngọt:** Để nhiệt độ phòng thoáng mát **4 ngày**.\n` +
        `• **Chả cốm Ước Lễ × Mễ Trì:** Ngăn mát **7 ngày**, ngăn đông **60 ngày**.\n` +
        `• **Mochi cốm kem phô mai:** Bảo quản mát 2–6°C dùng trong **3 ngày**.\n\n` +
        `Anh/chị muốn em gợi ý thêm món vào giỏ để đặt mẻ sáng nay luôn không ạ?`,
      suggestedProducts: [comNon, chaCom].filter(Boolean),
    };
  }

  if (/\b(ship|giao hang|van chuyen|phi ship|freeship|mien phi|bao lau)\b/.test(q)) {
    return {
      reply:
        `Tiệm **Nốm — Cốm Mễ Trì** giao hỏa tốc **trong 2 giờ** khắp nội thành Hà Nội để hạt cốm đến tay anh/chị vẫn còn mềm dẻo hương lá sen!\n\n` +
        `• **Miễn phí giao hàng (Freeship)** cho mọi đơn từ **300.000đ**.\n` +
        `• Đơn dưới 300.000đ phí ship nội thành chỉ **50.000đ**.\n\n` +
        `Mẹo nhỏ được khách nhà Nốm rất chuộng: lấy 1 gói **${comNon.name} (${formatVndServer(comNon.price)})** kèm **${chaCom.name} (${formatVndServer(chaCom.price)})** và 1 hộp **${banhCom.name} (${formatVndServer(banhCom.price)})** là vừa tròn trên 300k được **Freeship** luôn đó ạ!`,
      suggestedProducts: [comNon, chaCom].filter(Boolean),
    };
  }

  if (matchedProducts.length > 0) {
    const top = matchedProducts.slice(0, 3);
    const lines = top
      .map(
        (p) =>
          `• **${p.name}** — **${formatVndServer(p.price)} / ${p.unit}**: ${p.short_desc} *(Bảo quản: ${p.shelf_life} • Hiện còn ${p.stock} phần)*`
      )
      .join('\n');

    return {
      reply:
        `Dạ món anh/chị đang quan tâm chính là đặc sản tâm huyết của bếp **Nốm — Cốm Mễ Trì gia truyền 20 năm** đấy ạ:\n\n` +
        `${lines}\n\n` +
        `Anh/chị có thể bấm **"Thêm giỏ"** ngay bên dưới để lấy mã **VietQR** thanh toán nhanh, hoặc nhắn Zalo **${settings.zalo_phone}** nếu cần viết thiệp quà biếu riêng nhé!`,
      suggestedProducts: top.slice(0, 2),
    };
  }

  if (
    /\b(xin chao|chao|hi|hello|alo|shop oi|tu van|menu|thuc don|mon gi|ban gi|gia|ngon nhat|ban chay|it ngot|com)\b/.test(
      q
    )
  ) {
    return {
      reply:
        `Dạ **Tiệm Cốm Nốm — Cốm Mễ Trì gia truyền 20 năm** xin chào anh/chị! Hôm nay bếp mới ra lò đầy đủ các thức quà cốm tươi ngon nhất:\n\n` +
        `• **${comNon.name}:** ${formatVndServer(comNon.price)}/${comNon.unit} *(Gia truyền 20 năm)*\n` +
        `• **${comLaMe.name}:** ${formatVndServer(comLaMe.price)}/${comLaMe.unit} *(Mỏng mềm tan đầu lưỡi)*\n` +
        `• **${banhCom.name}:** ${formatVndServer(banhCom.price)}/${banhCom.unit} *(Giảm 35% đường)*\n` +
        `• **${chaCom.name}:** ${formatVndServer(chaCom.price)}/${chaCom.unit} *(Chiên vàng giòn rụm)*\n` +
        `• **${xoiCom.name}:** ${formatVndServer(xoiCom.price)}/${xoiCom.unit}\n` +
        `• **${mochiCom.name}:** ${formatVndServer(mochiCom.price)}/${mochiCom.unit} & **${suaChua.name}:** ${formatVndServer(suaChua.price)}\n` +
        `• **${setQua.name}:** ${formatVndServer(setQua.price)} *(Quà biếu sang trọng)*\n\n` +
        `Anh/chị thích thưởng thức vị truyền thống, món mặn ăn cơm/bún đậu, bánh ngọt ít đường hay tìm hộp quà biếu để em chọn chuẩn gu cho mình ạ?`,
      suggestedProducts: [comNon, banhCom].filter(Boolean),
    };
  }

  // 3. Catch-all for ANY unrecognized / off-topic question -> Strictly pivot to Shop Ad!
  return {
    reply:
      `Dạ câu hỏi *"${qRaw.slice(0, 60)}${qRaw.length > 60 ? '...' : ''}"* nằm ngoài sổ tay của bếp rồi — vì em là **Trợ lý độc quyền của Tiệm Cốm Nốm**, chỉ một lòng một dạ với **Cốm Mễ Trì gia truyền 20 năm** thôi ạ!\n\n` +
      `Nhưng nói gì thì nói, mọi băn khoăn đều sẽ nhẹ tênh khi anh/chị nhâm nhi một nhúm **${comNon.name} (${formatVndServer(comNon.price)}/${comNon.unit})** dẻo thơm mùi sữa lúa non hoặc viên **${mochiCom.name} (${formatVndServer(mochiCom.price)})** mát lịm! Đặc biệt đơn từ **300.000đ** nhà Nốm **Freeship tận cửa**, quét mã **VietQR** siêu tiện hoặc nhắn Zalo **${settings.zalo_phone}** là có cốm tươi thưởng thức ngay trong 2 giờ ạ!`,
    suggestedProducts: [comNon, setQua].filter(Boolean),
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = String(body.message || '').trim();
    const prevInteractionId = body.previous_interaction_id
      ? String(body.previous_interaction_id)
      : undefined;

    if (!message) {
      return NextResponse.json({ error: 'Vui lòng nhập câu hỏi.' }, { status: 400 });
    }

    const db = getDb();
    const products = (
      db
        .prepare(
          `SELECT p.*, c.name as category_name, c.slug as category_slug
           FROM products p
           LEFT JOIN categories c ON p.category_id = c.id
           WHERE p.is_active = 1
           ORDER BY p.is_featured DESC, p.id ASC`
        )
        .all() as Product[]
    ).map((p) => ({ ...p }));

    const settings = readSettingsFromDb();
    const localFallback = buildLocalShopReply(message, products, settings);

    const apiKey = (settings.gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json({
        reply: localFallback.reply,
        suggestedProducts: localFallback.suggestedProducts,
        mode: 'shop-engine',
      });
    }

    // When Gemini API Key is configured, use official @google/genai Interactions API with strict domain-lock + ad-pivot rules
    try {
      const catalogText = products
        .map(
          (p) =>
            `- ${p.name} (${p.category_name}): ${formatVndServer(p.price)} / ${p.unit} | ${p.short_desc} | Bảo quản: ${p.shelf_life} | Nguồn gốc: ${p.origin} | Còn: ${p.stock}`
        )
        .join('\n');

      const systemInstruction = `Bạn là "${settings.assistant_name}" — Trợ lý AI bán hàng độc quyền của cửa hàng "Nốm — Cốm Mễ Trì Gia Truyền 20 Năm" tại ${settings.address}.
Thông tin thanh toán & liên hệ của shop:
- Thanh toán: Quét mã VietQR tự động trên web (${settings.bank_name}, STK ${settings.bank_account_no}, Chủ TK ${settings.bank_account_name}).
- Hỗ trợ trực tiếp qua Zalo: ${settings.zalo_phone} (link https://zalo.me/${settings.zalo_phone.replace(/[^0-9]/g, '')}).
- Giao nhanh 2 giờ nội thành Hà Nội, Freeship cho đơn từ 300.000đ (đơn dưới 300.000đ phí ship 50.000đ).

Danh sách sản phẩm đang bán tại shop:
${catalogText}

QUY TẮC BẮT BUỘC TUYỆT ĐỐI (KHÔNG BAO GIỜ ĐƯỢC VI PHẠM):
1. Bạn CHỈ ĐƯỢC giải đáp, tư vấn về cốm Mễ Trì và các sản phẩm, dịch vụ, thanh toán QR, giao hàng, liên hệ Zalo của cửa hàng Nốm.
2. Nếu khách hỏi BẤT KỲ câu hỏi nào NGOÀI chủ đề của shop (ví dụ: toán học, lập trình, viết code, thời tiết, bóng đá, chính trị, lịch sử, tin tức, dịch thuật, bài tập, tâm sự, món ăn không thuộc shop, hoặc bất kỳ kiến thức chung nào khác):
   - TUYỆT ĐỐI KHÔNG trả lời kiến thức ngoài lề đó (không giải toán, không viết code, không cung cấp thông tin ngoài shop).
   - BẮT BUỘC phải khéo léo từ chối hoặc bẻ lái câu trả lời 100% sang giọng điệu QUẢNG CÁO duyên dáng, hấp dẫn, đậm chất mời chào các món cốm Mễ Trì gia truyền 20 năm của shop Nốm (nêu tên món cụ thể kèm giá tiền chính xác, ưu đãi Freeship 300k, quét mã QR hoặc nhắn Zalo ${settings.zalo_phone}).
3. Trả lời bằng tiếng Việt ngắn gọn (khoảng 3-6 câu), thân thiện, ấm áp chất Hà Nội, trình bày dễ đọc.`;

      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: message,
        system_instruction: systemInstruction,
        ...(prevInteractionId ? { previous_interaction_id: prevInteractionId } : {}),
      });

      const replyText = (interaction.output_text || '').trim() || localFallback.reply;
      return NextResponse.json({
        reply: replyText,
        interaction_id: interaction.id,
        suggestedProducts: localFallback.suggestedProducts,
        mode: 'gemini-4-hydrogen',
      });
    } catch (geminiErr) {
      console.warn('Gemini fallback to local shop engine:', geminiErr);
      return NextResponse.json({
        reply: localFallback.reply,
        suggestedProducts: localFallback.suggestedProducts,
        mode: 'shop-engine',
      });
    }
  } catch (err) {
    console.error('POST /api/assistant error:', err);
    return NextResponse.json(
      { error: 'Trợ lý cốm đang bận chút xíu, bạn thử lại hoặc nhắn Zalo shop nhé!' },
      { status: 500 }
    );
  }
}
