UPDATE tenders SET
  title = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(title, '&#039;', ''''), '&amp;', '&'), '&quot;', '"'), '&lt;', '<'), '&gt;', '>'), '&nbsp;', ' '),
  description = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(description, '&#039;', ''''), '&amp;', '&'), '&quot;', '"'), '&lt;', '<'), '&gt;', '>'), '&nbsp;', ' ')
WHERE title LIKE '%&#%' OR title LIKE '%&amp;%' OR description LIKE '%&#%' OR description LIKE '%&amp;%';
