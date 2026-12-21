use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RewriteResult {
    pub rewritten_query: String,
    pub rewrite_failed: bool,
    pub filters: Option<Value>,
    pub ranking_hints: Option<Value>,
}

pub async fn rewrite(prompt: &str, provider: &str) -> RewriteResult {
    match try_rewrite(prompt, provider).await {
        Ok(result) => result,
        Err(err) => {
            tracing::warn!(error = %err, "rewrite failed; using the original prompt");
            RewriteResult {
                rewritten_query: prompt.to_string(),
                rewrite_failed: true,
                filters: None,
                ranking_hints: None,
            }
        }
    }
}

async fn try_rewrite(prompt: &str, provider: &str) -> anyhow::Result<RewriteResult> {
    let (url, key, model, extra) = match provider {
        "groq" => {
            let key = std::env::var("GROQ_API_KEY")?;
            (
                "https://api.groq.com/openai/v1/chat/completions",
                key,
                "openai/gpt-oss-20b",
                json!({ "reasoning_effort": "low" }),
            )
        }
        _ => {
            let key = std::env::var("DEEPINFRA_API_KEY")?;
            (
                "https://api.deepinfra.com/v1/openai/chat/completions",
                key,
                "Qwen/Qwen3.5-9B",
                json!({ "enable_thinking": false }),
            )
        }
    };

    let mut body = json!({
        "model": model,
        "temperature": 0,
        "response_format": { "type": "json_object" },
        "messages": [
            {
                "role": "system",
                "content": "Rewrite the user prompt into a search query. Return JSON only: {\"rewritten_query\": string, \"filters\": object|null, \"ranking_hints\": object|null}. Do not answer the question."
            },
            { "role": "user", "content": prompt }
        ]
    });
    if let Some(obj) = extra.as_object() {
        for (k, v) in obj {
            body[k] = v.clone();
        }
    }

    let client = reqwest::Client::new();
    let response = client
        .post(url)
        .bearer_auth(key)
        .json(&body)
        .send()
        .await?
        .error_for_status()?;
    let payload: Value = response.json().await?;
    let content = payload["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("rewrite response missing content"))?;
    let parsed: Value = serde_json::from_str(content)?;
    let rewritten = parsed["rewritten_query"]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(prompt)
        .to_string();
    Ok(RewriteResult {
        rewritten_query: rewritten,
        rewrite_failed: false,
        filters: parsed.get("filters").cloned().filter(|v| !v.is_null()),
        ranking_hints: parsed
            .get("ranking_hints")
            .cloned()
            .filter(|v| !v.is_null()),
    })
}

pub fn looks_like_question(prompt: &str) -> bool {
    let trimmed = prompt.trim();
    if trimmed.ends_with('?') {
        return true;
    }
    let first = trimmed
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        first.as_str(),
        "who" | "what" | "when" | "where" | "why" | "how" | "which" | "is" | "are" | "does" | "do"
    )
}
