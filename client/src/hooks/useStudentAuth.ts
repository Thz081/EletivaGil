import { trpc } from "@/lib/trpc";

export function useStudentAuth() {
  const { data: student, isLoading, refetch } = trpc.studentAuth.me.useQuery(undefined, {
    retry: false,
    staleTime: 30_000,
  });

  return {
    student: student ?? null,
    isLoading,
    isAuthenticated: !!student,
    refetch,
  };
}
