export async function csrfToken() {
  const response = await fetch("/api/v1/auth/csrf/");
  if (!response.ok) throw new Error("دریافت اطلاعات نشست ممکن نشد.");
  const { csrf_token }: { csrf_token: string } = await response.json();
  return csrf_token;
}
