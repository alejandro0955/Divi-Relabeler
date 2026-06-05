import { NextResponse } from "next/server";
import {
	activeModel,
	callOpenRouter,
	extractJsonObject,
	hasOpenRouterKey,
	type ChatMessage,
} from "@/lib/openrouter";
import {
	buildLabelMessages,
	normalizeLabelMap,
	RETRY_DIRECTIVE,
} from "@/lib/labels-prompt";
import type { SectionDigest } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

async function nameSections(sections: SectionDigest[]): Promise<(string | null)[]> {
	const messages = buildLabelMessages(sections);
	const tokens = Math.min(2000, 300 + sections.length * 40);
	const content = await callOpenRouter(messages, { temperature: 0.3, maxTokens: tokens });
	try {
		return normalizeLabelMap(extractJsonObject<Record<string, unknown>>(content), sections.length);
	} catch {
		const retry: ChatMessage[] = [...messages, { role: "user", content: RETRY_DIRECTIVE }];
		const retried = await callOpenRouter(retry, { temperature: 0.1, maxTokens: tokens });
		return normalizeLabelMap(extractJsonObject<Record<string, unknown>>(retried), sections.length);
	}
}

export async function POST(req: Request) {
	if (!hasOpenRouterKey()) {
		return NextResponse.json(
			{
				error:
					"AI naming is not configured. Set OPENROUTER_API_KEY in your environment to enable it. Heuristic relabeling still works without it.",
			},
			{ status: 400 },
		);
	}

	let body: { sections?: SectionDigest[] };
	try {
		body = await req.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
	}

	const sections = Array.isArray(body.sections) ? body.sections : [];
	if (!sections.length) {
		return NextResponse.json(
			{ error: "No sections to name. Paste your Divi content first." },
			{ status: 400 },
		);
	}

	try {
		const labels = await nameSections(sections);
		const map: Record<string, string> = {};
		labels.forEach((l, i) => {
			if (l) map[String(i)] = l;
		});
		return NextResponse.json({ labels: map, model: activeModel() });
	} catch (err) {
		const message = err instanceof Error ? err.message : "Unknown error naming sections.";
		return NextResponse.json({ error: message }, { status: 502 });
	}
}
