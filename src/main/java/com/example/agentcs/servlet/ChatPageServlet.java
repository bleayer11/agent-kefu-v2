package com.example.agentcs.servlet;

import com.example.agentcs.dao.ChatDao;
import com.example.agentcs.entity.ChatSession;
import com.example.agentcs.entity.User;
import com.example.agentcs.service.ChatService;
import com.example.agentcs.util.Web;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;

/**
 * 聊天页。
 * urlPatterns 里写 "" 表示应用根路径，直接访问 http://localhost:8080/agent-kefu/ 也能进来。
 * 支持 /chat?sessionId=123 打开指定历史会话；id 不存在或不属于当前用户时回落到默认会话。
 */
@WebServlet(urlPatterns = {"/chat", ""})
public class ChatPageServlet extends HttpServlet {

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        User user = Web.currentUser(req);
        long sid = Web.paramLong(req, "sessionId", 0);

        ChatSession session = null;
        if (sid > 0) {
            ChatSession target = ChatDao.I.findSession(sid);
            // 只能打开自己的会话，防止越权看别人聊天记录
            if (target != null && target.getUserId().equals(user.getId())) {
                session = target;
            }
        }
        if (session == null) {
            session = ChatService.ensureSession(user.getId());
        }

        req.setAttribute("sessionId", session.getId());
        req.setAttribute("sessionStatus", session.getStatus());
        req.getRequestDispatcher("/WEB-INF/views/chat.jsp").forward(req, resp);
    }
}