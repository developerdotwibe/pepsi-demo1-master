import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{
    "category-slug": string;
  }>;
}

export default async function ProductCategoryPage({ params }: PageProps) {
  const { "category-slug": categorySlug } = await params;

  redirect(
    `/shop?category=${encodeURIComponent(categorySlug)}&search=1`
  );
}