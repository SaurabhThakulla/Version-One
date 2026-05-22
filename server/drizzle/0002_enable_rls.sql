  -- Enable RLS
    ALTER TABLE public.category ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.streaks ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.tasklogs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.post_votes ENABLE ROW LEVEL SECURITY;

    -- Policies
    CREATE POLICY "Users can view own profile" ON public.users
      FOR SELECT USING (auth.uid() = id);

    CREATE POLICY "Users see own streaks" ON public.streaks
      FOR ALL USING (auth.uid() = user_id);

    CREATE POLICY "Users see own tasks" ON public.tasks
      FOR ALL USING (auth.uid() = user_id);

    CREATE POLICY "Users see own tasklogs" ON public.tasklogs
      FOR ALL USING (auth.uid() = user_id);

    CREATE POLICY "Anyone can view posts" ON public.posts
      FOR SELECT USING (true);

    CREATE POLICY "Users can create posts" ON public.posts
      FOR INSERT WITH CHECK (auth.uid() = user_id);

    CREATE POLICY "Anyone can view votes" ON public.post_votes
      FOR SELECT USING (true);

    CREATE POLICY "Users can vote" ON public.post_votes
      FOR INSERT WITH CHECK (auth.uid() = user_id);

    CREATE POLICY "Anyone can view categories" ON public.category
      FOR SELECT USING (true);

    -- Indexes
    CREATE INDEX IF NOT EXISTS idx_post_votes_post_id ON public.post_votes (post_id);
    CREATE INDEX IF NOT EXISTS idx_post_votes_user_id ON public.post_votes (user_id);
    CREATE INDEX IF NOT EXISTS idx_posts_user_id ON public.posts (user_id);
    CREATE INDEX IF NOT EXISTS idx_streaks_user_id ON public.streaks (user_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON public.tasks (user_id);
