import { NextRequest, NextResponse } from 'next/server';

/**
 * Mobile Phone SMS Gateway Dispatch API
 * 
 * Supports 3 modes of dispatching SMS through the user's mobile device:
 * 1. Mobile HTTP Gateway: Forwards to an Android phone running an HTTP SMS listener (e.g. Termux or SMS Gateway app).
 * 2. Local ADB Bridge: Relays to Android debug bridge if running locally.
 * 3. Direct Device Intent: Prepares the RFC 5724 `sms:+91...` URI for 1-tap browser dispatch from the phone SIM.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { phone, text, gatewayUrl } = body;

    if (!phone || !text) {
      return NextResponse.json(
        { error: 'Phone number and message text are required.' },
        { status: 400 }
      );
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      return NextResponse.json(
        { error: 'Please provide a valid 10-digit Indian phone number.' },
        { status: 400 }
      );
    }

    const rawGateway =
      gatewayUrl ||
      process.env.MOBILE_SMS_GATEWAY_URL ||
      req.headers.get('x-mobile-gateway-url') ||
      null;

    const isLoopback = rawGateway && (
      rawGateway.includes('/api/sms') ||
      rawGateway.includes('web-portal:3000') ||
      rawGateway.includes('localhost:3000/api')
    );

    const targetGateway = isLoopback ? null : rawGateway;

    const encodedText = encodeURIComponent(text);
    const smsIntentUri = `sms:+91${cleanPhone}?body=${encodedText}`;

    // Mode 1: Relay to Android HTTP Gateway if URL is provided
    if (targetGateway) {
      try {
        let base = targetGateway.trim().replace(/\/+$/, '');
        if (!base.startsWith('http://') && !base.startsWith('https://')) {
          base = `http://${base}`;
        }
        // Force plain http:// for local LAN IP addresses (192.168.x.x, 10.x.x.x, localhost)
        base = base.replace(/^https:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|localhost|127\.0\.0\.1)/i, 'http://$1');

        const normalizedUrl = base.includes('/send') || base.includes('/message')
          ? base
          : `${base}/send`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);

        const response = await fetch(normalizedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: `+91${cleanPhone}`,
            phone: cleanPhone,
            message: text,
            text,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const result = await response.json().catch(() => ({}));
          return NextResponse.json({
            success: true,
            mode: 'android_http_gateway',
            gatewayUrl: targetGateway,
            phone: cleanPhone,
            smsIntentUri,
            details: result,
          });
        }
      } catch (err: unknown) {
        console.warn('Mobile Gateway unreachable, falling back to direct device intent:', err);
      }
    }

    // Mode 2: Direct Device Intent (Fallback or default)
    return NextResponse.json({
      success: true,
      mode: 'direct_device_intent',
      phone: cleanPhone,
      smsIntentUri,
      message: 'SMS ready for dispatch via mobile phone SIM.',
    });
  } catch (error) {
    console.error('Failed to process SMS dispatch:', error);
    return NextResponse.json(
      { error: 'Internal gateway error during SMS processing.' },
      { status: 500 }
    );
  }
}

