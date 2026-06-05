import { NextResponse } from "next/server";
import {
	activeModel,
	callOpenRouter,
	extractJsonObject,
	hasOpenRouterKey,
	type ChatMessage,
} from "@/lib/openrouter";
import {
	buildSeoMessages,
	normalizeSeoResult,
	RETRY_DIRECTIVE,
	type SeoRequest,
} from "@/lib/seo-prompt";

export const runtime = "nodejs";
export const maxDuration = 60;

// Lets the client know whether the AI generator is configured.
export async function GET() {
	return NextResponse.json({
		enabled: hasOpenRouterKey(),
		model: activeModel(),
	});
}

// Call the model and parse its JSON. If the first reply isn't valid JSON
// (e.g. a reasoning model leaked its working), re-ask once, firmly.
async function generateSeoFields(messages: ChatMessage[]) {
	const content = await callOpenRouter(messages, {
		temperature: 0.4,
		maxTokens: 1400,
	});
	try {
		return normalizeSeoResult(extractJsonObject<Record<string, unknown>>(content));
	} catch {
		const retry: ChatMessage[] = [
			...messages,
			{ role: "user", content: RETRY_DIRECTIVE },
		];
		const retried = await callOpenRouter(retry, {
			temperature: 0.2,
			maxTokens: 1200,
		});
		return normalizeSeoResult(extractJsonObject<Record<string, unknown>>(retried));
	}
}

export async function POST(req: Request) {
	if (!hasOpenRouterKey()) {
		return NextResponse.json(
			{
				error:
					"AI generation is not configured. Set OPENROUTER_API_KEY in your environment to enable it. The relabeler and YOAST checks still work without it.",
			},
			{ status: 400 },
		);
	}

	let body: Partial<SeoRequest>;
	try {
		body = await req.json();
	} catch {
		return NextResponse.json(
			{ error: "Invalid JSON request body." },
			{ status: 400 },
		);
	}

	const hasContent =
		(body.text && body.text.trim()) ||
		(body.headings && body.headings.length) ||
		(body.firstParagraph && body.firstParagraph.trim());
	if (!hasContent) {
		return NextResponse.json(
			{
				error:
					"No page content provided to analyze. Paste your Divi content first.",
			},
			{ status: 400 },
		);
	}

	const request: SeoRequest = {
		headings: Array.isArray(body.headings) ? body.headings : [],
		firstParagraph: body.firstParagraph || "",
		text: body.text || "",
		overview: typeof body.overview === "string" ? body.overview : undefined,
		keyphraseHint: body.keyphraseHint,
		language: body.language,
		include: body.include,
	};

	try {
		const fields = await generateSeoFields(buildSeoMessages(request));
		return NextResponse.json({ fields, model: activeModel(), stream: true });
	} catch (err) {
		const message =
			err instanceof Error
				? err.message
				: "Unknown error generating SEO content.";
		return NextResponse.json({ error: message }, { status: 502 });
	}
}
