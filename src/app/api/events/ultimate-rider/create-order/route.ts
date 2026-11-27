import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveEventCategory } from "@/lib/eventCategories";
import { applyCouponToBase, isActiveMember } from "@/lib/pricing";
import { drcEmailTemplate, sendEmail } from "@/lib/email";
import { escapePassText, renderSpectatorPass, spectatorPassDownloadUrl } from "@/lib/spectatorPass";
import Razorpay from "razorpay";
import { SPECTATOR_REGISTRATION_ENABLED } from "@/lib/eventRegistrationConfig";

async function getRazorpayInstance() {
    const settings = await prisma.siteSetting.findMany({
        where: { key: { in: ["razorpay_key_id", "razorpay_key_secret"] } },
    });
    const map: Record<string, string> = {};
    settings.forEach((s) => {
        map[s.key] = s.value;
    });

    const keyId = map.razorpay_key_id || process.env.RAZORPAY_KEY_ID || "";
    const keySecret = map.razorpay_key_secret || process.env.RAZORPAY_KEY_SECRET || "";

    if (!keyId || !keySecret) return null;

    return { instance: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId };
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const {
            category,
            categories,
            name,
            email,
            phone,
            city,
            bikeMake,
            bikeModel,
            experience,
            notes,
            stayBooked,
            acknowledgeOrganiser,
            couponCode,
            registrationType = "rider",
        } = body ?? {};

        if (registrationType === "spectator" && !SPECTATOR_REGISTRATION_ENABLED) {
            return NextResponse.json({ error: "Spectator registration is currently unavailable." }, { status: 403 });
        }

        const session = await getServerSession(authOptions);
        const userId = (session?.user as { id?: string } | undefined)?.id || null;
        if (registrationType === "rider" && !userId) {
            return NextResponse.json({ error: "Please sign in to register as a rider." }, { status: 401 });
        }

        // Normalise category input into a de-duplicated, sorted list of slugs.
        const categorySlugs: string[] = Array.from(
            new Set(
                (Array.isArray(categories) ? categories : category ? [category] : [])
                    .map((c: unknown) => String(c).trim())
                    .filter(Boolean),
            ),
        ).sort();

        if (!name || !email || !phone || !city) {
            return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
        }
        if (registrationType !== "rider" && registrationType !== "spectator") {
            return NextResponse.json({ error: "Invalid registration type." }, { status: 400 });
        }
        if (registrationType === "rider" && (categorySlugs.length === 0 || !bikeMake || !bikeModel || !experience)) {
            return NextResponse.json({ error: "Race category and rider details are required." }, { status: 400 });
        }
        if (registrationType === "rider" && acknowledgeOrganiser !== true) {
            return NextResponse.json({ error: "Please acknowledge the Organiser's right to determine category of participation." }, { status: 400 });
        }

        let event;
        let categorySlug: string;
        let categoryName: string;
        let entryAmount: number;
        if (registrationType === "rider") {
            const resolvedList = [];
            for (const slug of categorySlugs) {
                const resolved = await resolveEventCategory("drc-ultimate-rider", slug);
                if (!resolved) return NextResponse.json({ error: "Invalid or inactive category." }, { status: 400 });
                resolvedList.push(resolved);
            }
            const hasAmateur = resolvedList.some(({ category }) => category.slug.startsWith("amateurs-") || category.name.toLowerCase().includes("amateur"));
            const hasProfessional = resolvedList.some(({ category }) => category.slug.startsWith("pro-") || category.name.toLowerCase().includes("professional"));
            if (hasAmateur && hasProfessional) {
                return NextResponse.json({ error: "Amateur and Professional categories cannot be selected together." }, { status: 400 });
            }
            event = resolvedList[0].event;
            categorySlug = resolvedList.map((r) => r.category.slug).join(",");
            categoryName = resolvedList.map((r) => r.category.name).join(", ");
            entryAmount = resolvedList.reduce((sum, r) => sum + r.category.fee, 0);
        } else {
            event = await prisma.event.findUnique({ where: { slug: "drc-ultimate-rider" } });
            if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
            categorySlug = "spectator";
            categoryName = "Spectator pass";
            entryAmount = 0;
        }
        const wantsStay = registrationType === "rider" && stayBooked === true;
        if (wantsStay && (!event.stayEnabled || event.stayTotalTents < 1)) {
            return NextResponse.json({ error: "Tent stay is currently unavailable." }, { status: 409 });
        }

        const foodAmount = 0;
        const foodPackageName = null;
        const stayAmount = wantsStay ? event.stayPrice : 0;
        const membershipDiscount = registrationType === "rider" && userId && (await isActiveMember(userId)) ? Math.round(entryAmount * 0.1) : 0;
        const subtotal = entryAmount - membershipDiscount + foodAmount + stayAmount;
        if (couponCode != null && typeof couponCode !== "string") {
            return NextResponse.json({ error: "Invalid coupon code." }, { status: 400 });
        }
        const quote = await applyCouponToBase(entryAmount - membershipDiscount, subtotal, registrationType === "rider" ? couponCode?.trim().toUpperCase() : undefined);
        if (quote.error) return NextResponse.json({ error: quote.error }, { status: 400 });
        const amount = quote.finalAmount;
        const reservationExpiresAt = wantsStay ? new Date(Date.now() + 15 * 60 * 1000) : null;

        const rz = amount > 0 ? await getRazorpayInstance() : null;
        if (amount > 0 && !rz) {
            return NextResponse.json(
                { error: "Online payment is not configured yet. Please complete registration and pay via the instructions we email you." },
                { status: 503 },
            );
        }

        const order = amount > 0 && rz
            ? await rz.instance.orders.create({
                amount: amount * 100,
                currency: "INR",
                receipt: `ur_${registrationType === "rider" ? "rider" : categorySlug}_${Date.now()}`,
                notes: {
                    event: "drc-ultimate-rider",
                    registrationType,
                    category: categorySlug,
                    categoryName,
                    name,
                    email,
                    phone,
                    stayBooked: String(wantsStay),
                },
            })
            : null;

        const registrationData = {
            userId,
            eventSlug: event.slug,
            category: categorySlug,
            categoryName,
            amount,
            membershipDiscount,
            couponId: quote.coupon?.id ?? null,
            couponCode: quote.coupon?.code ?? null,
            couponDiscount: quote.discount,
            currency: "INR",
            paymentStatus: order ? "pending" : "paid",
            razorpayOrderId: order?.id ?? null,
            name: String(name),
            email: String(email),
            phone: String(phone),
            city: city ? String(city) : null,
            registrationType,
            attendanceDays: null,
            foodPackage: foodPackageName,
            foodAmount,
            bikeMake: registrationType === "rider" && bikeMake ? String(bikeMake) : null,
            bikeModel: registrationType === "rider" && bikeModel ? String(bikeModel) : null,
            experience: registrationType === "rider" && experience ? String(experience) : null,
            notes: notes ? String(notes) : null,
            stayBooked: wantsStay,
            stayAmount,
            reservationExpiresAt,
        };

        let registrationId: string;
        if (wantsStay || (!order && quote.coupon)) {
            registrationId = await prisma.$transaction(async (tx) => {
                if (wantsStay) {
                    const now = new Date();
                    const reservedTents = await tx.eventRegistration.count({
                    where: {
                        eventSlug: event.slug,
                        stayBooked: true,
                        status: "active",
                        deletedAt: null,
                        OR: [
                            { paymentStatus: "paid" },
                            { paymentStatus: "pending", reservationExpiresAt: { gt: now } },
                        ],
                    },
                });
                    if (reservedTents >= event.stayTotalTents) throw new Error("TENT_CAPACITY");
                }
                const registration = await tx.eventRegistration.create({ data: registrationData });
                if (!order && quote.coupon) {
                    await tx.coupon.updateMany({ where: { id: quote.coupon.id }, data: { usedCount: { increment: 1 } } });
                }
                return registration.id;
            }, { isolationLevel: "Serializable" });
        } else {
            const registration = await prisma.eventRegistration.create({ data: registrationData });
            registrationId = registration.id;
        }

        const passUrl = registrationType === "spectator" ? spectatorPassDownloadUrl(registrationId) : undefined;
        let passEmailSent: boolean | undefined;
        if (passUrl) {
            try {
                const pass = await renderSpectatorPass({ id: registrationId, name: registrationData.name });
                await sendEmail({
                    to: registrationData.email,
                    subject: "Your DRC Ultimate Rider spectator pass",
                    html: drcEmailTemplate({
                        title: "Your spectator pass is confirmed",
                        body: `<p style="color:#F1E9DD;line-height:1.7;">Hi ${escapePassText(registrationData.name)}, your free general-admission spectator pass for <strong>DRC Ultimate Rider</strong> is confirmed.</p>
                        <p style="color:#F1E9DD;line-height:1.7;"><strong>12-13 December 2026</strong><br/>Bengaluru</p>
                        <p style="color:#F1E9DD;line-height:1.7;">Registration reference: ${escapePassText(registrationId)}</p>
                        <p style="color:#B9A886;line-height:1.7;">Your pass is attached as a PNG image and is also available to download below. Spectator admission only; race entry, meals and tent stay are not included.</p>`,
                        ctaText: "Download spectator pass",
                        ctaUrl: passUrl,
                    }),
                    attachments: [{ filename: "drc-ultimate-rider-spectator-pass.png", content: pass, contentType: "image/png" }],
                });
                passEmailSent = true;
            } catch (error) {
                passEmailSent = false;
                console.error("[ultimate-rider spectator pass email]", error);
            }
        }

        return NextResponse.json({
            freeBooking: !order,
            registrationId,
            passUrl,
            passEmailSent,
            orderId: order?.id,
            amount,
            currency: "INR",
            key: rz?.keyId,
            categoryName,
            stayAmount,
            foodAmount,
        });
    } catch (err) {
        if (err instanceof Error && err.message === "TENT_CAPACITY") {
            return NextResponse.json({ error: "All tents have just been reserved. Please try again without tent stay." }, { status: 409 });
        }
        if (typeof err === "object" && err !== null && "code" in err && err.code === "P2034") {
            return NextResponse.json({ error: "Tent availability changed during checkout. Please try again." }, { status: 409 });
        }
        console.error("[ultimate-rider create-order]", err);
        return NextResponse.json({ error: "Failed to create payment order." }, { status: 500 });
    }
}
