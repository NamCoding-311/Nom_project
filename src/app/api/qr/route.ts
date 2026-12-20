import { NextResponse } from 'next/server';
import QRCode from 'qrcode';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const text =
      searchParams.get('text') || 'NỐM - CỐM MỄ TRÌ GIA TRUYỀN 20 NĂM - THANH TOÁN QR';

    const svg = await QRCode.toString(text, {
      type: 'svg',
      margin: 2,
      width: 300,
      color: {
        dark: '#18281C',
        light: '#FFFFFF',
      },
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ error: 'QR generation error' }, { status: 500 });
  }
}
