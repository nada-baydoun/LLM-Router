"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Bot, Check, Copy, Loader2, Send, User } from "lucide-react";

type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
	model?: string;
};

export default function ChatPage() {
	const [messages, setMessages] = useState<ChatMessage[]>([
		{
			id: crypto.randomUUID(),
			role: "assistant",
			content: "Hi! I’m your AI assistant. How can I help today?",
		},
	]);
	const [input, setInput] = useState("");
	const [loading, setLoading] = useState(false);
	const containerRef = useRef<HTMLDivElement | null>(null);
	const inputRef = useRef<HTMLTextAreaElement | null>(null);
		const [copiedId, setCopiedId] = useState<string | null>(null);

	// Auto-scroll to bottom when messages change
	useEffect(() => {
		containerRef.current?.scrollTo({
			top: containerRef.current.scrollHeight,
			behavior: "smooth",
		});
	}, [messages]);

	async function handleSend(text?: string) {
		const content = (text ?? input).trim();
		if (!content || loading) return;

		setInput("");
		setLoading(true);

		const userMsg: ChatMessage = {
			id: crypto.randomUUID(),
			role: "user",
			content,
		};
		const asstId = crypto.randomUUID();
		const asstMsg: ChatMessage = {
			id: asstId,
			role: "assistant",
			content: "",
		};

		setMessages(prev => [...prev, userMsg, asstMsg]);

		try {
			const res = await fetch("/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					messages: [
						{ role: "system", content: "You are a helpful assistant." },
						...messages
							.filter(m => m.role === "user" || m.role === "assistant")
							.map(m => ({ role: m.role, content: m.content })),
						{ role: "user", content },
					],
				}),
			});

							if (!res.ok) {
				throw new Error(`Request failed: ${res.status}`);
			}

									const contentType = res.headers.get("content-type") || "";
									let answer = "";
									let model: string | undefined = undefined;
					if (contentType.includes("application/json")) {
						const data = await res.json();
										answer = data?.answer ?? data?.message ?? JSON.stringify(data);
										model = data?.model ?? data?.routedModel;
					} else {
						answer = await res.text();
					}

									setMessages(prev =>
										prev.map(m => (m.id === asstId ? { ...m, content: answer, model } : m))
									);
		} catch (err: unknown) {
			const msg = (() => {
				if (typeof err === "string") return err;
				if (typeof err === "object" && err !== null && "message" in err) {
					const maybeMsg = (err as { message?: unknown }).message;
					if (typeof maybeMsg === "string") return maybeMsg;
				}
				return "";
			})();
			setMessages(prev =>
				prev.map(m =>
					m.id === asstId
						? { ...m, content: `Sorry, something went wrong. ${msg}` }
						: m
				)
			);
		} finally {
			setLoading(false);
			inputRef.current?.focus();
		}
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			handleSend();
		}
	}

	function handleReset() {
		setMessages([
			{
				id: crypto.randomUUID(),
				role: "assistant",
				content: "Hi! I’m your AI assistant. How can I help today?",
			},
		]);
		setInput("");
		inputRef.current?.focus();
	}

	async function copyToClipboard(id: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			setCopiedId(id);
			setTimeout(() => setCopiedId(null), 1500);
		} catch {
			// no-op
		}
	}

			return (
			<div className="relative flex h-dvh max-h-dvh w-full flex-col">
				{/* Decorative background */}
						<div className="pointer-events-none absolute inset-0 -z-10">
							<div className="absolute left-1/2 top-[-20%] h-[60vh] w-[80vw] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
				</div>

				{/* Header */}
				<header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
					<div className="mx-auto max-w-3xl px-4 py-3">
						<div className="flex items-center justify-between">
										<div className="flex items-center gap-2">
											<div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground"><Bot className="h-4 w-4" /></div>
											<h1 className="text-lg font-semibold">LLM Router</h1>
										</div>
										<div className="flex items-center gap-2">
											<Button variant="ghost" size="sm" onClick={handleReset}>New chat</Button>
										</div>
						</div>
					</div>
				</header>

				{/* Messages */}
				<main ref={containerRef} className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 py-6">
					<div className="space-y-5">
						{messages.map(m => (
							<MessageRow
								key={m.id}
								message={m}
								onCopy={() => copyToClipboard(m.id, m.content)}
								copied={copiedId === m.id}
							/>
						))}
					</div>
				</main>

				{/* Composer */}
				  <footer className="sticky bottom-0 z-10 border-t bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/60">
					<div className="mx-auto max-w-3xl px-4 py-4">
					  <div className="rounded-xl border bg-card/95 p-2 shadow-sm supports-[backdrop-filter]:bg-card/60">
							<div className="flex items-end gap-2">
								<textarea
									ref={inputRef}
									value={input}
									onChange={e => setInput(e.target.value)}
									onKeyDown={handleKeyDown}
									placeholder="Message…"
									rows={1}
													className={cn(
														"max-h-40 min-h-12 w-full resize-none rounded-lg bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground",
														"focus-visible:ring-1 focus-visible:ring-ring"
													)}
								/>
								<Button onClick={() => handleSend()} disabled={loading || !input.trim()} className="shrink-0">
									{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
									<span className="sr-only">Send</span>
								</Button>
							</div>
							<div className="mt-1 px-1 text-[10px] text-muted-foreground">
								Press Enter to send, Shift+Enter for newline
							</div>
						</div>
					</div>
				</footer>
			</div>
		);
}

	function MessageRow({
		message,
		onCopy,
		copied,
	}: {
		message: ChatMessage;
		onCopy: () => void;
		copied: boolean;
	}) {
		const isUser = message.role === "user";
		return (
			<div className={cn("group grid grid-cols-[auto,1fr] items-start gap-3", isUser && "grid-cols-[1fr,auto]")}> 
				{!isUser && (
					<div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
						<Bot className="h-4 w-4" />
					</div>
				)}

				<div
					className={cn(
						"relative max-w-[85%] whitespace-pre-wrap rounded-2xl border px-4 py-3 text-sm leading-relaxed",
						isUser
							? "ml-auto rounded-br-md bg-primary text-primary-foreground border-transparent shadow-sm"
							: "rounded-bl-md bg-muted/60 text-foreground backdrop-blur-sm border-border"
					)}
				>
					{!isUser && message.model && (
						<div className="mb-1 flex items-center gap-2 text-[10px] text-muted-foreground">
							<span className="rounded-full border px-2 py-0.5">{message.model}</span>
						</div>
					)}
					{message.content}
					{!isUser && message.content && (
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="absolute right-1.5 top-1.5 h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100"
							onClick={onCopy}
							aria-label={copied ? "Copied" : "Copy"}
							title={copied ? "Copied" : "Copy"}
						>
							{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
						</Button>
					)}
				</div>

				{isUser && (
					<div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
						<User className="h-4 w-4" />
					</div>
				)}
			</div>
		);
	}
