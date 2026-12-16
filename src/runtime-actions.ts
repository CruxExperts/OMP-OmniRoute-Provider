/** Relative to the validated /v1 base. No caller or catalog supplies paths. */
export const RUNTIME_ACTIONS = {
	embed: { path: "embeddings", eligibility: "model", input: "text-list", result: "vectors" },
	"embed-media": { path: "multimodal-embeddings", eligibility: "model", input: "media", result: "vectors" },
	rerank: { path: "rerank", eligibility: "model", input: "documents", result: "scores" },
	moderate: { path: "moderations", eligibility: "model", input: "text", result: "moderation" },
	image: { path: "images/generations", eligibility: "model", input: "prompt", result: "image" },
	"edit-image": { path: "images/edits", eligibility: "model", input: "image-prompt", result: "image" },
	upscale: { path: "images/upscale", eligibility: "listing", input: "image", result: "image" },
	video: { path: "videos/generations", eligibility: "model", input: "prompt", result: "video" },
	music: { path: "music/generations", eligibility: "model", input: "prompt", result: "audio" },
	speech: { path: "audio/speech", eligibility: "model", input: "voice", result: "binary" },
	transcribe: { path: "audio/transcriptions", eligibility: "model", input: "audio", result: "transcript" },
	translate: { path: "audio/translations", eligibility: "model", input: "audio", result: "transcript" },
	ocr: { path: "ocr", eligibility: "model", input: "document", result: "markdown" },
	tokens: { path: "responses/input_tokens", alternate: "messages/count_tokens", eligibility: "model", input: "text", result: "estimate" },
	decide: { path: "systemone", alternate: "decisions", eligibility: "listing", input: "question", result: "answer" },
	search: { path: "search", eligibility: "listing", input: "query", result: "search" },
	fetch: { path: "web/fetch", eligibility: "service", input: "url", result: "content" },
	map: { path: "web/map", eligibility: "service", input: "url", result: "links" },
	classify: { path: "classify", eligibility: "service", input: "labels", result: "provider" },
	segment: { path: "segment", eligibility: "service", input: "text", result: "provider" },
	sound: { path: "sound-generation", eligibility: "service", input: "text", result: "binary" },
	"music-plan": { path: "music/plan", eligibility: "service", input: "prompt", result: "provider" },
} as const;
export type RuntimeAction = keyof typeof RUNTIME_ACTIONS;
export const actionNames = Object.keys(RUNTIME_ACTIONS) as RuntimeAction[];

export function eligibleId(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0 && value.length <= 1024
		&& [...value].length <= 512 && !/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(value);
}
