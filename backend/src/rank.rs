use uuid::Uuid;

#[derive(Clone, Debug)]
pub struct StreamHit {
    pub id: Uuid,
    pub source_id: Uuid,
}

#[derive(Clone, Debug)]
pub struct FusedHit {
    pub id: Uuid,
    pub source_id: Uuid,
    pub score: f64,
    pub best_rank: usize,
}

pub fn rrf_fuse(
    lexical: &[StreamHit],
    vector: &[StreamHit],
    w_lex: f64,
    w_vec: f64,
    rrf_k: f64,
) -> Vec<FusedHit> {
    let lex_active = !lexical.is_empty();
    let vec_active = !vector.is_empty();
    let active_weight =
        (if lex_active { w_lex } else { 0.0 }) + (if vec_active { w_vec } else { 0.0 });
    if active_weight == 0.0 {
        return Vec::new();
    }
    let max_attain = active_weight * (1.0 / (rrf_k + 1.0));

    let mut ids: Vec<Uuid> = lexical.iter().chain(vector.iter()).map(|h| h.id).collect();
    ids.sort();
    ids.dedup();

    let mut fused = Vec::new();
    for id in ids {
        let lex_rank = lexical.iter().position(|h| h.id == id).map(|i| i + 1);
        let vec_rank = vector.iter().position(|h| h.id == id).map(|i| i + 1);
        let source_id = lexical
            .iter()
            .chain(vector.iter())
            .find(|h| h.id == id)
            .map(|h| h.source_id)
            .unwrap_or(id);
        let mut weighted = 0.0;
        let mut matched = 0;
        let mut best_rank = usize::MAX;
        if let Some(rank) = lex_rank {
            weighted += w_lex * (1.0 / (rrf_k + rank as f64));
            matched += 1;
            best_rank = best_rank.min(rank);
        }
        if let Some(rank) = vec_rank {
            weighted += w_vec * (1.0 / (rrf_k + rank as f64));
            matched += 1;
            best_rank = best_rank.min(rank);
        }
        let mut score = weighted / max_attain;
        if matched > 1 {
            score *= 1.0 + 0.05 * (matched as f64 - 1.0);
        }
        fused.push(FusedHit {
            id,
            source_id,
            score,
            best_rank,
        });
    }

    fused.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(a.best_rank.cmp(&b.best_rank))
            .then(a.id.cmp(&b.id))
    });
    fused
}

pub fn diversify(hits: Vec<FusedHit>, max_per_source: usize, limit: usize) -> Vec<FusedHit> {
    if max_per_source == 0 {
        return hits.into_iter().take(limit).collect();
    }
    let mut taken = Vec::new();
    let mut leftover = Vec::new();
    let mut counts: Vec<(Uuid, usize)> = Vec::new();
    for hit in hits {
        let count = counts
            .iter()
            .find(|(id, _)| *id == hit.source_id)
            .map(|(_, n)| *n)
            .unwrap_or(0);
        if count < max_per_source && taken.len() < limit {
            if let Some((_, n)) = counts.iter_mut().find(|(id, _)| *id == hit.source_id) {
                *n += 1;
            } else {
                counts.push((hit.source_id, 1));
            }
            taken.push(hit);
        } else {
            leftover.push(hit);
        }
    }
    for hit in leftover {
        if taken.len() >= limit {
            break;
        }
        taken.push(hit);
    }
    taken
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hit(n: u8, source: u8) -> StreamHit {
        StreamHit {
            id: Uuid::from_u128(n as u128),
            source_id: Uuid::from_u128(source as u128),
        }
    }

    #[test]
    fn lexical_only_does_not_collapse_when_vector_is_empty() {
        let lexical = vec![hit(1, 1), hit(2, 1), hit(3, 2)];
        let fused = rrf_fuse(&lexical, &[], 0.4, 0.6, 60.0);
        assert_eq!(fused[0].id, Uuid::from_u128(1));
        assert!(fused[0].score > fused[1].score);
        assert!((fused[0].score - 1.0).abs() < 1e-9);
    }

    #[test]
    fn agreement_boosts_a_hit_returned_by_both_streams() {
        let lexical = vec![hit(1, 1), hit(2, 1)];
        let vector = vec![hit(2, 1), hit(3, 2)];
        let fused = rrf_fuse(&lexical, &vector, 0.4, 0.6, 60.0);
        assert_eq!(fused[0].id, Uuid::from_u128(2));
    }

    #[test]
    fn diversity_backfills_so_the_cap_never_shrinks_the_list() {
        let fused = rrf_fuse(
            &[hit(1, 1), hit(2, 1), hit(3, 1), hit(4, 1), hit(5, 2)],
            &[],
            0.4,
            0.6,
            60.0,
        );
        let out = diversify(fused, 3, 5);
        assert_eq!(out.len(), 5);
        assert_eq!(out[3].id, Uuid::from_u128(5));
    }
}
