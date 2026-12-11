-- For installations that previously allowed only self/shuttle. No RSVP data is modified.
alter table public.guest_responses
  drop constraint guest_responses_transport_check,
  drop constraint pickup_matches_group,
  add constraint guest_responses_transport_check check (transport in ('self', 'shuttle', 'online')),
  add constraint pickup_matches_group check (
    (transport in ('self', 'online') and pickup_point is null) or
    (transport = 'shuttle' and pickup_point is not null and
      ((guest_group = 'groom' and pickup_point = 1) or (guest_group = 'bride' and pickup_point = 2)))
  );
