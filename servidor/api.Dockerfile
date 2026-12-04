FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY . .
RUN chmod +x mvnw && ./mvnw -B -ntp -DskipTests package
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /src/target/psa-gestor-api.jar app.jar
USER 10001:10001
ENV JAVA_TOOL_OPTIONS="-Xms128m -Xmx512m -Duser.timezone=UTC"
ENTRYPOINT ["java","-jar","app.jar"]
