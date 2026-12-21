use serde::Serialize;

#[derive(Clone, Debug, Serialize)]
pub struct Heading {
    pub text: String,
    pub anchor: String,
    pub level: u8,
    pub offset: usize,
}

pub fn headings(body: &str) -> Vec<Heading> {
    let mut out = Vec::new();
    let mut offset = 0;
    let mut used: Vec<String> = Vec::new();
    for line in body.split_inclusive('\n') {
        let trimmed = line.trim_end_matches(['\n', '\r']);
        if let Some(heading) = parse_heading(trimmed) {
            let mut anchor = slug(&heading.1);
            let base = anchor.clone();
            let mut n = 2;
            while used.iter().any(|a| a == &anchor) {
                anchor = format!("{base}-{n}");
                n += 1;
            }
            used.push(anchor.clone());
            out.push(Heading {
                text: heading.1,
                anchor,
                level: heading.0,
                offset,
            });
        }
        offset += line.len();
    }
    out
}

pub fn heading_above(body: &str, offset: usize) -> Option<Heading> {
    headings(body).into_iter().rfind(|h| h.offset <= offset)
}

pub fn slug(text: &str) -> String {
    let mut out = String::new();
    let mut dash = false;
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            dash = false;
        } else if !out.is_empty() && !dash {
            out.push('-');
            dash = true;
        }
    }
    out.trim_end_matches('-').to_string()
}

fn parse_heading(line: &str) -> Option<(u8, String)> {
    let hashes = line.chars().take_while(|c| *c == '#').count();
    if hashes == 0 || hashes > 6 {
        return None;
    }
    let rest = line[hashes..].strip_prefix(' ')?;
    let text = rest.trim().trim_end_matches('#').trim();
    if text.is_empty() {
        None
    } else {
        Some((hashes as u8, text.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn citation_uses_the_heading_above_the_span() {
        let body = "# Ranking\nUse RRF.\n## Fusion\nRanks fuse.\n";
        let offset = body.find("Ranks fuse").unwrap();
        let heading = heading_above(body, offset).unwrap();
        assert_eq!(heading.text, "Fusion");
        assert_eq!(heading.anchor, "fusion");
    }
}
