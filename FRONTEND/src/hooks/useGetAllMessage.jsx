import { prependMessages, setMessages, setPinnedMessage } from "@/redux/chatSlice";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getErrorMessage } from "@/lib/utils";
import { apiUrl } from "@/lib/api";
import { removeConversationNotifications } from "@/redux/rtnSlice";

const useGetAllMessage = () => {
  const dispatch = useDispatch();
  // Select only the primitive ID so online/offline lastSeen updates on selectedUser
  // never trigger a full chat reload / loading spinner!
  const selectedUserId = useSelector((store) => store.auth.selectedUser?._id);
  const [state, setState] = useState({ loading: false, error: null });
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const fetchSeqRef = useRef(0);

  const fetchAllMessage = useCallback(async () => {
    if (!selectedUserId) return;
    const seq = ++fetchSeqRef.current;
    setState({ loading: true, error: null });
    try {
      const res = await axios.get(
        apiUrl(`/api/v1/message/all/${selectedUserId}?limit=30`),
        { withCredentials: true },
      );
      if (seq !== fetchSeqRef.current) return;
      if (res.data.success) {
        dispatch(setMessages(res.data.messages || []));
        dispatch(setPinnedMessage(res.data.pinnedMessage || null));
        setHasMore(Boolean(res.data.hasMore));
        await axios.patch(
          apiUrl(`/api/v1/message/read/${selectedUserId}`),
          {},
          { withCredentials: true },
        );
        if (seq !== fetchSeqRef.current) return;
        dispatch(removeConversationNotifications({ userId: selectedUserId }));
      }
      setState({ loading: false, error: null });
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      setState({
        loading: false,
        error: getErrorMessage(error, "Unable to load messages."),
      });
    }
  }, [dispatch, selectedUserId]);

  const loadOlderMessages = useCallback(
    async (oldestMessageId) => {
      if (!selectedUserId || !oldestMessageId || loadingMore || !hasMore) {
        return false;
      }
      const seq = fetchSeqRef.current;
      setLoadingMore(true);
      try {
        const res = await axios.get(
          apiUrl(
            `/api/v1/message/all/${selectedUserId}?limit=30&before=${oldestMessageId}`,
          ),
          { withCredentials: true },
        );
        if (seq !== fetchSeqRef.current) return false;
        if (res.data.success && Array.isArray(res.data.messages)) {
          dispatch(prependMessages(res.data.messages));
          setHasMore(Boolean(res.data.hasMore));
          return true;
        }
        return false;
      } catch (error) {
        console.error("loadOlderMessages error:", error);
        return false;
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoadingMore(false);
        }
      }
    },
    [dispatch, hasMore, loadingMore, selectedUserId],
  );

  useEffect(() => {
    setHasMore(false);
    setLoadingMore(false);
    fetchAllMessage();
  }, [fetchAllMessage]);

  return {
    ...state,
    hasMore,
    loadingMore,
    loadOlderMessages,
    retry: fetchAllMessage,
  };
};
export default useGetAllMessage;
