-- 고객 관계 메모 (예: 멘티, 선배기업, 투자사, 협력사). 구분(기관·기업)과 따로 자유롭게 적는다
alter table public.mentor_contacts add column if not exists relation text not null default '' check (char_length(relation) <= 100);

notify pgrst, 'reload schema';
